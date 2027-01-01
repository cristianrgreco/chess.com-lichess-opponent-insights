import { countWhoAvoid, findShareSlipping, levelToAsk, likeliest } from "../src/at-your-level.js";

const gameOf = (site, rating) => ({ site, players: { you: { rating }, opponent: {} } });
const guesses = (...shares) => shares.map((share, i) => ({ fen: `after ${i}`, share }));

test.each([
  ["lichess", 1540, 1500],
  ["lichess", 1560, 1600],
  ["lichess", 640, 1100],
  ["lichess", 2600, 1900],
  ["chesscom", 1240, 1500],
  ["chesscom", 500, 1100],
  ["lichess", null, null],
])("asks the network for a player's level: %s %s", (site, rating, level) => {
  expect(levelToAsk(gameOf(site, rating))).toEqual(level);
});

test("leaves out the moves that hardly anyone plays", () => {
  expect(likeliest(guesses(0.01, 0.6, 0.02, 0.37)).map(({ share }) => share)).toEqual([0.6, 0.37]);
  expect(likeliest(likeliest(guesses(0.5, 0.3, 0.2)))).toHaveLength(3);
});

test("counts the players whose move would have cost at least half as much", async () => {
  const chances = { "after 0": 60, "after 1": 46, "after 2": 20 };
  const chanceAfter = async (fen) => chances[fen];

  expect(await findShareSlipping(guesses(0.5, 0.3, 0.2), { before: 60, after: 20 }, chanceAfter)).toBeCloseTo(0.2);
  expect(await findShareSlipping(guesses(0.5, 0.3, 0.2), { before: 60, after: 48 }, chanceAfter)).toBeCloseTo(0.5);
});

test.each([
  ["most avoid it", 1500, 0.05, 9],
  ["nearly as many avoid it", 1500, 0.16, 8],
  ["it's nothing special", 1500, 0.5, null],
  ["few do better", 1500, 0.9, 2],
  ["almost nobody does better", 1500, 1, 1],
  ["beginners whom the network doesn't know", 700, 0.05, null],
  ["players stronger than the network", 2300, 0.9, null],
  ["strong players, in something that weaker ones avoid too", 2300, 0.05, 9],
])("says how many avoid a slip only when that says something: %s", (_, rating, slipping, count) => {
  expect(countWhoAvoid(gameOf("lichess", rating), slipping)).toEqual(count);
});
