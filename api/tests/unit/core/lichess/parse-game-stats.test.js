import { parseGameStats } from "@/core/lichess/parse-game-stats.js";
import { lichessGames } from "../../../support/fixtures.js";

const game = (winner, status) => ({ winner, status });

test("should return how wins and losses ended as fractions of wins and of losses", () => {
  const games = [
    game("white", "mate"),
    game("white", "resign"),
    game("white", "resign"),
    game("white", "outoftime"),
    game("black", "mate"),
    game("black", "timeout"),
    game(undefined, "draw"),
  ];

  expect(parseGameStats(games, "white")).toEqual({
    numberOfGames: 7,
    win: { mateRate: 0.25, resignRate: 0.5, outOfTimeRate: 0.25 },
    lose: { mateRate: 0.5, resignRate: 0, outOfTimeRate: 0 },
  });
});

test("should return stats from the point of view of the colour", () => {
  const games = [game("white", "mate"), game("black", "resign")];

  expect(parseGameStats(games, "black")).toEqual({
    numberOfGames: 2,
    win: { mateRate: 0, resignRate: 1, outOfTimeRate: 0 },
    lose: { mateRate: 1, resignRate: 0, outOfTimeRate: 0 },
  });
});

test("should return null rates when there are no wins or no losses", () => {
  expect(parseGameStats([game("white", "mate")], "white").lose).toEqual({
    mateRate: null,
    resignRate: null,
    outOfTimeRate: null,
  });
  expect(parseGameStats([], "white")).toEqual({
    numberOfGames: 0,
    win: { mateRate: null, resignRate: null, outOfTimeRate: null },
    lose: { mateRate: null, resignRate: null, outOfTimeRate: null },
  });
});

test("should parse stats for real games", () => {
  // White won 10 (3 by mate, 4 by resignation, 2 on time, 1 by the opponent leaving), lost 9 (3, 4, 2), drew 1
  expect(parseGameStats(lichessGames(), "white")).toEqual({
    numberOfGames: 20,
    win: { mateRate: 0.3, resignRate: 0.4, outOfTimeRate: 0.2 },
    lose: { mateRate: 3 / 9, resignRate: 4 / 9, outOfTimeRate: 2 / 9 },
  });
});
