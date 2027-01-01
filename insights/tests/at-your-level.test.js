import { countFewWhoAvoid, levelToAsk, likeliest } from "../src/at-your-level.js";
import { analyseRecorded, recordedGames, recordedPeople } from "./support/recorded-analysis.js";

const gameOf = (site, rating) => ({ site, players: { you: { rating }, opponent: {} } });
const guesses = (...shares) => shares.map((share, i) => ({ fen: `after ${i}`, share }));

test.each([
  ["lichess", 1540, 1500],
  ["lichess", 1560, 1600],
  ["lichess", 640, 1100],
  ["lichess", 2050, 1900],
  ["lichess", 2060, null],
  ["chesscom", 1240, 1500],
  ["chesscom", 500, 1100],
  ["chesscom", 1800, null],
  ["lichess", null, null],
])("asks the network for a player's level: %s %s", (site, rating, level) => {
  expect(levelToAsk(gameOf(site, rating))).toEqual(level);
});

test("leaves out the moves that hardly anyone plays", () => {
  expect(likeliest(guesses(0.01, 0.6, 0.02, 0.37)).map(({ share }) => share)).toEqual([0.6, 0.37]);
  expect(likeliest(likeliest(guesses(0.5, 0.3, 0.2)))).toHaveLength(3);
});

const PLAYED = "after 0";
const count = (shares, chances, after) => {
  const chanceAfter = async (fen) => chances[Number(fen.split(" ")[1])];
  return countFewWhoAvoid(guesses(...shares), { before: 60, after, played: PLAYED }, chanceAfter);
};

test.each([
  ["nearly everyone slips", [0.5, 0.4, 0.1], [20, 25, 60], 2],
  ["everyone slips", [0.6, 0.4], [20, 25], 1],
  ["half of them find something better", [0.5, 0.5], [20, 60], null],
  ["others lose less than half as much", [0.5, 0.4, 0.1], [20, 45, 60], null],
  ["a quick look doesn't see what's wrong with the move", [0.5, 0.4, 0.1], [55, 20, 20], null],
])("says how many avoid a slip, but only when few do: %s", async (_, shares, chances, few) => {
  expect(await count(shares, chances, 20)).toEqual(few);
});

test("says nothing about a move that cost little", async () => {
  expect(await count([0.9, 0.1], [51, 20], 51)).toBeNull();
});

test("never says that few avoid a move when many would have played another good one", async () => {
  let told = 0;
  for (const { id } of recordedGames()) {
    const { game, analysis } = await analyseRecorded(id);
    for (const { ply, avoiding } of analysis.moments.filter((moment) => moment.avoiding)) {
      const moves = await recordedPeople(game)(game.positions.slice(0, ply + 1));
      const share = moves.find(({ uci }) => uci === game.moves[ply].uci)?.share ?? 0;
      expect(share, `${id}, ${game.moves[ply].san}`).toBeLessThanOrEqual(1 - avoiding / 10 + 0.1);
      told++;
    }
  }
  expect(told).toBeGreaterThan(5);
});
