import { webcrypto } from "node:crypto";
import { createHash } from "node:crypto";
import { fireEvent, screen } from "@testing-library/react";
import { Feedback } from "@/components/Feedback.jsx";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/config.js", async (original) => ({ ...(await original()), SENDS_REPORTS: true }));

const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

afterEach(() => vi.unstubAllGlobals());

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
