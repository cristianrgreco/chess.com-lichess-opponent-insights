import { createHash, webcrypto } from "node:crypto";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { Feedback } from "@/components/Feedback.jsx";
import { sendReport } from "@/usage/reports.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/config.js", async (original) => ({ ...(await original()), SENDS_REPORTS: true }));

const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => localStorage.clear());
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

describe("while an answer is on its way", () => {
  let arrive;
  const sent = () => fetch.mock.calls.map(([, { body }]) => JSON.parse(body));
  const note = () => screen.getByRole("textbox");

  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto);
    const answer = new Promise((resolve) => (arrive = (ok) => act(async () => resolve({ ok }))));
    vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(answer).mockResolvedValue({ ok: true }));
    renderInEnglish(<Feedback game={recordedGame("chesscom-031")} ply={null} kind="lostEarly" sentence="Why" />);
  });

  test("takes no other answer, and shows that one", async () => {
    screen.getByRole("button", { name: "Yes" }).focus();
    press("Yes");
    press("Yes");
    press("No");
    expect(screen.getByRole("button", { name: "Yes" })).toHaveFocus();

    await arrive(true);
    expect(await screen.findByRole("status")).toHaveTextContent("Thanks, glad it helped.");
    expect(sent().map(({ isUseful }) => isUseful)).toEqual([true]);
  });

  test("keeps the form as it was sent, and lets the player try again when it fails", async () => {
    press("No");
    fireEvent.change(note(), { target: { value: "Which bishop?" } });
    press("Send");
    press("Send");
    press("Cancel");
    fireEvent.click(screen.getByLabelText("Hard to follow"));
    expect(note()).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Hard to follow")).not.toBeChecked();

    await arrive(false);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(note()).not.toHaveAttribute("readonly");
    press("Send");
    expect(await screen.findByRole("status")).toHaveTextContent("Thanks. This helps us improve it.");
    expect(sent().map(({ note }) => note)).toEqual(["Which bishop?", "Which bishop?"]);
  });
});

describe('a note after "Yes"', () => {
  const sent = () => fetch.mock.calls.map(([, { body }]) => JSON.parse(body));
  const status = () => screen.findByRole("status");

  beforeEach(async () => {
    vi.stubGlobal("crypto", webcrypto);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    renderInEnglish(<Feedback game={recordedGame("chesscom-031")} ply={26} kind="ignoredThreat" sentence="Why" />);
    press("Yes");
    expect(await status()).toHaveTextContent("Thanks, glad it helped.");
  });

  async function add(note) {
    press("Add a note");
    fireEvent.change(screen.getByLabelText("What would you like to tell us?"), { target: { value: note } });
    press("Send");
    expect(await status()).toHaveTextContent("Thanks for your note.");
  }

  test("asks for no reasons, and is sent as an addition, not as another answer", async () => {
    press("Add a note");
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(screen.queryAllByRole("checkbox")).toEqual([]);
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    press("Cancel");

    await add(" Show the board after it ");

    expect(sent().map(({ isUseful, note, isAddedNote }) => [isUseful, note, isAddedNote])).toEqual([
      [true, "", undefined],
      [true, "Show the board after it", true],
    ]);
    expect(screen.queryByRole("button", { name: "Add a note" })).toBeNull();
  });

  test('is there the next time, and an answer after "Change" is a new one', async () => {
    await add("Which bishop?");
    cleanup();
    renderInEnglish(<Feedback game={recordedGame("chesscom-031")} ply={26} kind="ignoredThreat" sentence="Why" />);
    expect(await status()).toHaveTextContent("Thanks for your note.");

    press("Change");
    press("Yes");
    expect(await status()).toHaveTextContent("Thanks, glad it helped.");

    expect(sent().at(-1)).toMatchObject({ isUseful: true, note: "" });
    expect(sent().at(-1)).not.toHaveProperty("isAddedNote");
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

test("sends nothing from a browser that a program controls, so that our own checks don't count", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("navigator", { ...navigator, webdriver: true });

  expect(await sendReport({ type: "card", hasStockfish: true })).toBe(true);
  expect(fetch).not.toHaveBeenCalled();

  vi.stubGlobal("navigator", { ...navigator, webdriver: false });
  expect(await sendReport({ type: "card", hasStockfish: true })).toBe(true);
  expect(fetch).toHaveBeenCalledOnce();
});
