import { speedOf } from "../src/clocks.js";
import { createGame, lastClock } from "../src/game.js";
import { readGames } from "./support/games.js";

const MOVES = ["e4", "e5", "Nf3", "Nc6"];
const createTimedGame = (details) =>
  createGame({
    id: "test",
    site: "lichess",
    side: "white",
    result: "won",
    ending: "resignation",
    moves: MOVES,
    ...details,
  });
const spentIn = (game) => game.moves.map(({ spent }) => spent);

test("works out the time spent on each move, with the increment", () => {
  const game = createTimedGame({ timeControl: { initial: 180, increment: 2 }, clocks: [180, 178, 175, 170] });

  expect(spentIn(game)).toEqual([0, 2, 7, 10]);
});

test("doesn't take a halved Lichess clock for a long think", () => {
  const berserk = { timeControl: { initial: 300, increment: 3 }, clocks: [150, 300, 146, 290] };

  expect(spentIn(createTimedGame(berserk))).toEqual([0, 0, 4, 13]);
  expect(createTimedGame(berserk).initial).toEqual(150);
  expect(spentIn(createTimedGame({ ...berserk, side: "black" }))).toEqual([0, 0, 4, 13]);
});

test.each([
  ["lichess", [0, 2, 7, 6]],
  ["chesscom", [2, 4, 7, 8]],
])("knows whether %s adds the increment after the move that ends the game", (site, spent) => {
  const checkmate = { site, result: "lost", ending: "checkmate", moves: ["f3", "e5", "g4", "Qh4#"] };
  const game = createTimedGame({
    ...checkmate,
    timeControl: { initial: 180, increment: 2 },
    clocks: [180, 178, 175, 172],
  });

  expect(spentIn(game)).toEqual(spent);
});

test("ignores clocks that don't match the moves", () => {
  const game = createTimedGame({ timeControl: { initial: 60, increment: 0 }, clocks: [60, 59] });

  expect(game.initial).toBeNull();
  expect(spentIn(game)).toEqual([null, null, null, null]);
});

test("knows how much time was left when the game ended, not only after the last move", () => {
  const timed = { timeControl: { initial: 60, increment: 0 }, clocks: [59, 58, 50, 45] };
  const game = createTimedGame({ ...timed, finalClock: 12 });

  expect([lastClock(game, true), lastClock(game, false)]).toEqual([12, 45]);
  expect(lastClock(createTimedGame(timed), true)).toEqual(50);
});

test("names the speed as each site does", () => {
  for (const { site, speed, timeControl } of readGames()) {
    if (timeControl) expect([timeControl, speedOf(site, timeControl)]).toEqual([timeControl, speed]);
  }
  expect(speedOf("lichess", null)).toBeNull();
});
