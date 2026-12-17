import { parseResults } from "@/analytics/lichess/parse-results.js";

test("should return the result of each game, in the same order", () => {
  const games = [{ winner: "black" }, { winner: "white" }, {}, { winner: "black" }];

  expect(parseResults(games, "white")).toEqual(["lose", "win", "draw", "lose"]);
  expect(parseResults(games, "black")).toEqual(["win", "lose", "draw", "win"]);
});
