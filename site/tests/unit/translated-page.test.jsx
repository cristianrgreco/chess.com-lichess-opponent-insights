import { fireEvent, screen } from "@testing-library/react";
import { GameRow } from "@/components/GameRow.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { GameView } from "@/pages/game/GameView.jsx";
import { keyOf } from "@/storage/saved.js";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { translatePage } from "./support/translate-page.js";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));

const ID = "chesscom-031";
const LIBRARY = {
  games: [],
  players: [],
  problems: [],
  storyOf: () => undefined,
  beingRead: new Set(),
  asking: new Set(),
  batch: { id: 0, toRead: ["a"], read: 0, total: 1, isNew: false },
};
beforeEach(() => useLibrary.mockReturnValue(LIBRARY));

const press = (name) => fireEvent.click(screen.getByRole("button", { name }));

test("steps through a game and shows a better move after a translator has replaced the page's text", async () => {
  const { game, analysis } = await analyseRecorded(ID);
  renderInEnglish(<GameView game={game} analysis={analysis} line={null} />);
  const heading = () => document.querySelector(".card h2");
  expect(heading()).toHaveTextContent("Move 14 decided it");
  translatePage();

  press("Previous move");
  press("Next move");
  expect(heading()).toHaveTextContent("Move 14 decided it");

  translatePage();
  press("Show a better move");
  expect(heading()).toHaveTextContent("14.Qxc2");
});

test("adds the result to a game's row after a translator has replaced the page's text", async () => {
  const { game, analysis } = await analyseRecorded(ID, { onlyTheStory: true });
  const { rerender } = renderInEnglish(<GameRow game={game} story={null} />);
  const row = screen.getByRole("link");
  const opponent = row.querySelector(".game-row__text > span").textContent;
  translatePage();

  rerender(<GameRow game={game} story={analysis} />);

  expect(row.querySelector(".game-row__text > span")).toHaveTextContent(`Resigned ${opponent}`);
});

test("says that a waiting game is being analysed after a translator has replaced the page's text", () => {
  const game = recordedGame(ID);
  useLibrary.mockReturnValue({ ...LIBRARY, games: [game] });
  const { rerender } = renderInEnglish(<GamesPage />);
  const row = screen.getByRole("listitem");
  expect(row).toHaveTextContent("Waiting");
  translatePage();

  useLibrary.mockReturnValue({ ...LIBRARY, games: [game], beingRead: new Set([keyOf(game)]) });
  rerender(<GamesPage />);

  expect(row).toHaveTextContent("Analysing…");
  expect(row).not.toHaveTextContent("Waiting");
});
