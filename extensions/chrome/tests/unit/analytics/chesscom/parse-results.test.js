import { parseResults } from "@/analytics/chesscom/parse-results.js";
import { createGame } from "../../../support/chesscom.js";

test("should return the result of each game, in the same order", () => {
  const games = [
    createGame({ result: "resigned" }),
    createGame({ result: "win" }),
    createGame({ result: "stalemate" }),
    createGame({ result: "timeout" }),
  ];

  expect(parseResults(games, "white")).toEqual(["lose", "win", "draw", "lose"]);
  expect(parseResults(games, "black")).toEqual(["win", "lose", "draw", "win"]);
});
