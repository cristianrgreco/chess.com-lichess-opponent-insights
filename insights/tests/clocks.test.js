import { inferTimeControl, remainingClocks } from "../src/clocks.js";
import { createGame } from "../src/game.js";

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
