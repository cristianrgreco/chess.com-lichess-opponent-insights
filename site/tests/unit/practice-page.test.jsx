import { screen } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));

test("has nothing to replay without lost games", async () => {
  const { game, analysis } = await analyseRecorded("chesscom-037", { onlyTheStory: true });
  expect(game.result).toEqual("won");
  useLibrary.mockReturnValue({ games: [game], storyOf: () => analysis, read: 1, readable: 1, isChecking: false });

  renderInEnglish(<PracticePage />);

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Nothing to replay yet");
  expect(screen.getByRole("link", { name: "All your games" })).toHaveAttribute("href", "/games");
});
