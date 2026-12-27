import nock from "nock";
import { readFixture, readJsonFixture } from "./fixtures.js";

export function mockLichessPlayer({
  gamesStatus = 200,
  games = readFixture("lichess/games.ndjson"),
  performanceStatus = 200,
  performance = readJsonFixture("lichess/perf-blitz.json"),
  ratingHistoryStatus = 200,
  ratingHistory = readJsonFixture("lichess/rating-history.json"),
  analysedGamesStatus = 200,
  analysedGames = "",
  delay = 0,
} = {}) {
  const requests = { inFlight: 0, maxInFlight: 0, paths: [], analysedGamesQuery: undefined };
  const reply = (path, body, status) => async () => {
    requests.paths.push(path);
    requests.inFlight++;
    requests.maxInFlight = Math.max(requests.maxInFlight, requests.inFlight);
    await new Promise((resolve) => setTimeout(resolve, delay));
    requests.inFlight--;
    return [status, body];
  };

  const lichess = nock("https://lichess.org/api", { reqheaders: { authorization: "Bearer token" } });
  lichess
    .get("/games/user/DrNykterstein")
    .query(({ analysed }) => !analysed)
    .reply(reply("games", games, gamesStatus));
  lichess.get("/user/DrNykterstein/perf/blitz").reply(reply("perf", performance, performanceStatus));
  lichess.get("/user/DrNykterstein/rating-history").reply(reply("rating-history", ratingHistory, ratingHistoryStatus));
  lichess
    .get("/games/user/DrNykterstein")
    .query((query) => {
      if (query.analysed !== "true") return false;
      requests.analysedGamesQuery = query;
      return true;
    })
    .reply(reply("analysed-games", analysedGames, analysedGamesStatus));
  return { lichess, requests };
}
