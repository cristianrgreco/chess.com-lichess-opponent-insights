import { parseMoveTimes } from "@/core/lichess/parse-move-times.js";
import { lichessGames } from "../../../support/fixtures.js";

test("should return the time remaining and time taken for each move, adding back the increment", () => {
  // A 3+2 game: white's clock after their first 4 moves is 180.03, 180.51, 180.43, 180.99
  const [game] = lichessGames();
  expect(game.clock.increment).toEqual(2);

  const [moveTimes] = parseMoveTimes([game], "white");

  expect(moveTimes.slice(0, 3)).toEqual([
    [180.03, 1.52],
    [180.51, 2.08],
    [180.43, 1.44],
  ]);
  expect(moveTimes).toHaveLength(14);
});

test("should return move times for black", () => {
  const game = { clocks: [6000, 6000, 5900, 5500, 5800, 5000], clock: { initial: 60, increment: 0 } };

  expect(parseMoveTimes([game], "black")).toEqual([
    [
      [60, 5],
      [55, 5],
    ],
  ]);
});

test("should keep moves in the order they were played", () => {
  // Without increment, a player's clock only goes down, but with increment it can go up
  const game = { clocks: [18000, 0, 18100, 0, 17900, 0], clock: { initial: 180, increment: 2 } };

  expect(parseMoveTimes([game], "white")).toEqual([
    [
      [180, 1],
      [181, 4],
    ],
  ]);
});

test("should return no move times for a game without clocks", () => {
  expect(parseMoveTimes([{ status: "mate" }], "white")).toEqual([[]]);
});

test("should never return negative times for real games", () => {
  for (const colour of ["white", "black"]) {
    const moveTimes = parseMoveTimes(lichessGames(), colour);
    expect(moveTimes).toHaveLength(20);
    for (const [timeRemaining, timeTaken] of moveTimes.flat()) {
      expect(timeRemaining).toBeGreaterThanOrEqual(0);
      expect(timeTaken).toBeGreaterThanOrEqual(0);
    }
  }
});
