import { createHash, webcrypto } from "node:crypto";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Feedback } from "@/components/Feedback.jsx";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/config.js", async (original) => ({ ...(await original()), SENDS_REPORTS: true }));

const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

afterEach(() => vi.unstubAllGlobals());

test("takes the focus along from the question to the form and the answer, and back", async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
  renderInEnglish(<Feedback game={recordedGame("chesscom-014")} ply={null} kind="lostOnTime" sentence="Why" />);
  const part = () => document.querySelector(".feedback");
  expect(document.body).toHaveFocus();

  press("No");
  expect(part()).toHaveFocus();
  expect(part().tagName).toEqual("FORM");

  press("Cancel");
  expect(part()).toHaveFocus();
  press("Yes");
  await screen.findByText("Thanks, glad it helped.");
  await waitFor(() => expect(part()).toHaveFocus());

  press("Change");
  expect(screen.getByRole("group", { name: "Was this useful?" })).toHaveFocus();
});

test("sends an answer once, however often it's pressed, and can send another after that", async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  renderInEnglish(<Feedback game={recordedGame("chesscom-031")} ply={null} kind="lostEarly" sentence="Why" />);

  press("Yes");
  press("Yes");
  await screen.findByRole("alert");
  expect(fetch).toHaveBeenCalledTimes(1);

  fetch.mockResolvedValue({ ok: true });
  press("Yes");
  await screen.findByText("Thanks, glad it helped.");
  expect(fetch).toHaveBeenCalledTimes(2);
});

describe("while an answer is on its way", () => {
  const NOTE = { target: { value: "Which bishop?" } };
  const answers = [];
  const sent = () => fetch.mock.calls.map(([, { body }]) => JSON.parse(body)).map(({ isUseful }) => isUseful);
  const arrive = () => act(async () => answers.forEach((resolve) => resolve({ ok: true })));

  beforeEach(() => {
    localStorage.clear();
    answers.length = 0;
    vi.stubGlobal("crypto", webcrypto);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((resolve) => answers.push(resolve))),
    );
    renderInEnglish(<Feedback game={recordedGame("chesscom-031")} ply={null} kind="lostEarly" sentence="Why" />);
  });

  test("a change to No is sent too, and is the one that's kept", async () => {
    press("Yes");
    await waitFor(() => expect(sent()).toEqual([true]));
    press("No");
    fireEvent.change(screen.getByRole("textbox"), NOTE);
    press("Send");
    await waitFor(() => expect(sent()).toEqual([true, false]));

    await arrive();
    expect(screen.getByRole("status")).toHaveTextContent("Thanks. This helps us improve it.");
  });

  test("a note that's being written stays when it arrives", async () => {
    press("Yes");
    await waitFor(() => expect(sent()).toEqual([true]));
    press("No");
    fireEvent.change(screen.getByRole("textbox"), NOTE);

    await arrive();
    expect(screen.getByRole("textbox")).toHaveValue("Which bishop?");
  });
});

test("sends what wasn't useful about an explanation, and says when it can't", async () => {
  const game = recordedGame("chesscom-031");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  vi.stubGlobal("crypto", webcrypto);
  renderInEnglish(<Feedback game={game} ply={26} kind="ignoredThreat" sentence="They were already threatening it." />);

  press("No");
  fireEvent.click(screen.getByLabelText("Hard to follow"));
  fireEvent.change(screen.getByLabelText("Anything else? (optional)"), { target: { value: "Which bishop? " } });
  expect(screen.getByText(/but not your name/)).toBeVisible();
  press("Send");
  expect(await screen.findByRole("alert")).toHaveTextContent("That couldn’t be sent. Try again.");

  fetch.mockResolvedValue({ ok: true });
  press("Send");
  expect(await screen.findByText("Thanks. This helps us improve it.")).toBeVisible();

  const [address, { body, headers }] = fetch.mock.lastCall;
  expect(address).toEqual("/report");
  expect(headers["x-amz-content-sha256"]).toEqual(createHash("sha256").update(body).digest("hex"));
  expect(JSON.parse(body)).toEqual({
    type: "feedback",
    isUseful: false,
    reasons: ["unclear"],
    note: "Which bishop?",
    kind: "ignoredThreat",
    position: game.positions[26],
    move: "Nb5",
    language: "en",
    sentence: "They were already threatening it.",
  });
});
