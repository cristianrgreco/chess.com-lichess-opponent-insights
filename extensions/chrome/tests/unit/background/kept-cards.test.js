import { findKeptCard, keepCard } from "@/background/kept-cards.js";
import { readGame } from "@/postgame/read-game.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";
import { createStorageArea } from "../chrome-storage.js";

const MOST_KEPT = 10;
const CARD = { words: { title: "Level until move 52" }, address: "https://example.com/1" };

function createGame({ kind = "closeWin", id = "abcd1234", side } = {}) {
  const game = finishedGame(kind);
  return readGame({ site: "lichess", side: side ?? game.side, export: { ...toLichessExport(game), id } });
}

beforeEach(() => vi.stubGlobal("chrome", { storage: { session: createStorageArea() } }));

test("gives a kept card back for the same game, side and language", async () => {
  await keepCard(createGame(), "en", CARD);

  expect(await findKeptCard(createGame(), "en")).toEqual(CARD);
});

test.each([
  ["game", { id: "wxyz5678" }, "en"],
  ["side", { side: "black" }, "en"],
  ["language", {}, "ru"],
  ["moves, when Chess.com's board and address don't agree", { kind: "whatWon" }, "en"],
])("never gives it back for another %s", async (_, other, language) => {
  await keepCard(createGame(), "en", CARD);

  expect(await findKeptCard(createGame(other), language)).toBeNull();
});

test("only keeps the last few cards", async () => {
  const games = Array.from({ length: MOST_KEPT + 1 }, (_, i) => createGame({ id: `game${i}` }));
  for (const game of games) await keepCard(game, "en", CARD);

  const kept = await Promise.all(games.map((game) => findKeptCard(game, "en")));

  expect(kept).toEqual([null, ...Array(MOST_KEPT).fill(CARD)]);
});
