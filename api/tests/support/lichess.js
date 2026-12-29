import nock from "nock";
import { flipColour } from "@/core/lichess/utils.js";
import { readFixture, readJsonFixture } from "./fixtures.js";

export const LAST_PLAYED = readJsonFixture("lichess/perf-blitz.json").stat.playStreak.lastDate;

let gamesCreated = 0;

export function createLichessGame({
  result = "win",
  colour = "white",
  rated = true,
  perf = "blitz",
  createdAt = Date.parse(LAST_PLAYED) - 300_000,
  lastMoveAt = Date.parse(LAST_PLAYED),
  opening = { name: "Ruy Lopez" },
  moves = "e4 e5 Nf3 Nc6 Bb5",
  user = { name: "DrNykterstein", id: "drnykterstein" },
  rival = { user: { name: "rival", id: "rival" } },
  rating,
  ratingDiff,
} = {}) {
  const winner = { win: colour, lose: flipColour(colour) }[result];
  return {
    id: `game-${gamesCreated++}`,
    rated,
    perf,
    createdAt,
    lastMoveAt,
    status: winner ? "mate" : "draw",
    winner,
    opening,
    moves,
    pgn: "",
    players: { [colour]: { user, rating, ratingDiff }, [flipColour(colour)]: rival },
  };
}

export const toNdjson = (games) => games.map((game) => `${JSON.stringify(game)}\n`).join("");

export function mockLichessPlayer({
  gamesStatus = 200,
  games = readFixture("lichess/games.ndjson"),
  performanceStatus = 200,
  performance = readJsonFixture("lichess/perf-blitz.json"),
  streakGamesStatus = 200,
  streakGames = toNdjson(["lose", "lose", "win"].map((result) => createLichessGame({ result }))),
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
    .query(({ clocks }) => clocks)
    .reply(reply("games", games, gamesStatus));
  lichess.get("/user/DrNykterstein/perf/blitz").reply(reply("perf", performance, performanceStatus));
  lichess
    .get("/games/user/DrNykterstein")
    .query(({ clocks, analysed }) => !clocks && !analysed)
    .reply(reply("streak", streakGames, streakGamesStatus));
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
