import { inferTimeControl, remainingClocks, speedOf } from "../src/clocks.js";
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

test("ignores clocks that don't match the moves", () => {
  const game = createTimedGame({ timeControl: { initial: 60, increment: 0 }, clocks: [60, 59] });

  expect(game.initial).toBeNull();
  expect(spentIn(game)).toEqual([null, null, null, null]);
});

test.each([
  [{ initial: 300, increment: 0 }],
  [{ initial: 180, increment: 2 }],
  [{ initial: 60, increment: 1 }],
  [{ initial: 600, increment: 5 }],
])("recognises %o from the times on the page", (timeControl) => {
  const spent = Array.from({ length: 61 }, (_, ply) => 1 + (ply % 5) / 2);
  const clocks = remainingClocks(spent, timeControl);

  expect(inferTimeControl(spent, [clocks.at(-1), clocks.at(-2)])).toEqual(timeControl);
});

test("doesn't guess an unusual time control", () => {
  expect(inferTimeControl([5, 5, 5, 5], [432, 432])).toBeNull();
});

test("allows for time spent on a move that was never made", () => {
  const spent = Array.from({ length: 61 }, () => 1);
  const [white, black] = [180 - 31, 180 - 30];

  expect(inferTimeControl(spent, [white, black - 40])).toEqual({ initial: 180, increment: 0 });
  expect(inferTimeControl(spent, [white - 40, black])).toBeNull();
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

test("doesn't guess when two time controls fit equally well", () => {
  const spent = Array.from({ length: 80 }, () => 1);

  expect(inferTimeControl(spent, [20, 20])).toBeNull();
});
