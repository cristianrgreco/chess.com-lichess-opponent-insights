import { act } from "react";
import { fireEvent, screen } from "@testing-library/react";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { download } from "@/engine/download.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { GameView } from "@/pages/game/GameView.jsx";
import { keyOf } from "@/storage/saved.js";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";
import { sayItIsLosing } from "./support/say-it-is-losing.js";
import { translatePage } from "./support/translate-page.js";

vi.mock("@/engine/browser-engine.js", async (original) => ({
  ...(await original()),
  createBrowserEngine: vi.fn(() => ({ evaluate: vi.fn(), stop: vi.fn() })),
}));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));

const ID = "chesscom-031";
const WAY_BACK = /^Back to/;
const LIBRARY = {
  games: [],
  players: [],
  problems: [],
  storyOf: () => undefined,
  beingRead: new Set(),
  asking: new Set(),
  batch: { id: 0, toRead: ["a"], read: 0, total: 1, isNew: false },
};
beforeEach(() => {
  useLibrary.mockReturnValue(LIBRARY);
  download.set({ share: null, isReady: false });
});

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

test("tries a move, plays on and goes back after a translator has replaced the page's text", async () => {
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(sayItIsLosing), stop: vi.fn() });
  const { game, analysis } = await analyseRecorded(ID);
  renderInEnglish(<GameView game={game} analysis={analysis} line={null} />);
  const heading = () => document.querySelector(".card h2");
  const pressAndTranslate = async (name) => {
    translatePage();
    await act(async () => press(name));
  };

  await pressAndTranslate(/^a4\b/);
  await pressAndTranslate(/^c2\b/);
  expect(heading()).toHaveTextContent("Qxc2 works");
  expect(document.querySelector(".card")).toHaveTextContent("That takes their bishop.");

  await pressAndTranslate("See what follows");
  expect(document.querySelector(".card")).toHaveTextContent("The engine expects");

  await pressAndTranslate(WAY_BACK);
  expect(heading()).toHaveTextContent("Move 14 decided it");
  expect(screen.queryByRole("button", { name: WAY_BACK })).toBeNull();
});

test("goes from explaining a game to a failed download after a translator has replaced the page's text", async () => {
  const { game, analysis } = await analyseRecorded(ID);
  const view = (more) => <GameView game={game} analysis={{ ...analysis, ...more }} line={null} />;
  const { rerender } = renderInEnglish(view({ phase: "explaining" }));
  const note = () => document.querySelector(".moments__note");
  expect(note()).toHaveTextContent("Working out why…");
  translatePage();

  rerender(view({ phase: "interrupted", problem: "download" }));

  expect(note()).toHaveTextContent("Couldn’t download Stockfish");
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

test("explains and closes a missing game after a translator has replaced the page's text", () => {
  const players = [["chesscom", "somebody"]];
  useLibrary.mockReturnValue({ ...LIBRARY, players, games: [recordedGame(ID)], mayBeMissingGames: true });
  renderInEnglish(<GamesPage />);
  const hint = screen.getByRole("button", { name: "Missing a game?" });
  translatePage();

  fireEvent.click(hint);
  translatePage();
  expect(hint.parentElement).toHaveTextContent("games can take half an hour");

  fireEvent.click(hint);
  expect(hint.parentElement).not.toHaveTextContent("games can take half an hour");
});

test("says that a waiting game is being analysed after a translator has replaced the page's text", () => {
  const game = recordedGame(ID);
  useLibrary.mockReturnValue({ ...LIBRARY, games: [game] });
  const { rerender } = renderInEnglish(<GamesPage />);
  const row = screen.getByRole("listitem");
  useLibrary.mockReturnValue({ ...LIBRARY, games: [game], beingRead: new Set([keyOf(game)]) });
  rerender(<GamesPage />);
  expect(row).toHaveTextContent("Waiting");
  translatePage();

  act(() => download.set({ share: null, isReady: true }));

  expect(row).toHaveTextContent("Analysing…");
  expect(row).not.toHaveTextContent("Waiting");
});

test("goes from the download to the games after a translator has replaced the page's text", () => {
  download.set({ share: 0.5, isReady: false });
  renderInEnglish(<ReadingStatus library={LIBRARY} />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Downloading Stockfish: 0.92 MB");
  translatePage();

  act(() => download.set({ share: null, isReady: true }));

  expect(status).toHaveTextContent("1 game");
  expect(status).not.toHaveTextContent("Downloading");
});
