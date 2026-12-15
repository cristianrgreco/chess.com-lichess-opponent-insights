import nock from "nock";
import { fetchGames, MAX_ARCHIVES } from "@/analytics/chesscom/fetch-games.js";
import { timeouts, UpstreamError } from "@/analytics/upstream.js";
import { createGame } from "../../../support/chesscom.js";
import { readJsonFixture } from "../../../support/fixtures.js";

const ARCHIVES = "/pub/player/opponent/games/archives";
const archive = (month) => `https://api.chess.com/pub/player/opponent/games/2024/${month}`;

let chesscom;

beforeEach(() => {
  chesscom = nock("https://api.chess.com");
});

afterEach(() => {
  expect(chesscom.isDone()).toBe(true);
});

const game = (endTime, options = {}) => createGame({ endTime, ...options });

function stallRequestsTo(stalledUrl) {
  const originalFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation((url, options) =>
    url === stalledUrl
      ? new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason)))
      : originalFetch(url, options),
  );
}

const gamesFrom = async (...args) => (await fetchGames(...args)).games;

test("should return the last X games", async () => {
  const games = [game(1), game(2), game(3)];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[2], games[1], games[0]]);
});

test("should match the player's username case insensitively", async () => {
  const games = [game(1, { username: "Opponent" })];
  chesscom.get("/pub/player/OPPONENT/games/archives").reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await gamesFrom(3, "OPPONENT", "blitz", "white")).toEqual(games);
});

test("should fetch archives newest first until X games are found, returning games newest first", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11), archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [game(5), game(6)] });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(3), game(4)] });

  const games = await gamesFrom(3, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual([6, 5, 4]);
});

test("should fetch all archives if there are fewer than X games", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11)] });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(2)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games: [game(1)] });

  const games = await gamesFrom(60, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual([2, 1]);
});

test("should only return games of the game type", async () => {
  const games = [game(1, { gameType: "rapid" }), game(2), game(3, { gameType: "bullet" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should only return games the player played as the colour", async () => {
  const games = [game(1, { colour: "black" }), game(2), game(3, { colour: "black" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should not return chess variants", async () => {
  const games = [game(1, { rules: "chess960" }), game(2), game(3, { rules: "crazyhouse" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should handle a player with no archives", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [] });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([]);
});

test("should handle an archive without games", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, {});

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([]);
});

test("should throw an upstream error when the player does not exist", async () => {
  chesscom.get(ARCHIVES).reply(404, { code: 0, message: "User not found." });

  await expect(fetchGames(3, "opponent", "blitz", "white")).rejects.toEqual(new UpstreamError("chesscom", 404));
});

test("should only look at the most recent archives", async () => {
  const months = Array.from({ length: MAX_ARCHIVES + 1 }, (_, i) => i + 1);
  chesscom.get(ARCHIVES).reply(200, { archives: months.map(archive) });
  for (const month of months.slice(1)) {
    chesscom.get(`/pub/player/opponent/games/2024/${month}`).reply(200, { games: [game(month)] });
  }

  const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual(months.slice(1).reverse());
  expect(gamesBeforeGap).toEqual(Infinity);
});

describe("when archives cannot be fetched", () => {
  const archivePath = (month) => `/pub/player/opponent/games/2024/${month}`;

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11), archive(12)] });
  });

  test.each([404, 410, 500, 503])("should skip an archive that responds with a %i", async (status) => {
    chesscom.get(archivePath(12)).reply(200, { games: [game(5), game(6)] });
    chesscom.get(archivePath(11)).reply(status, { code: 0, message: "An internal error has occurred." });
    chesscom.get(archivePath(10)).reply(200, { games: [game(1)] });

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([6, 5, 1]);
    expect(gamesBeforeGap).toEqual(2);
  });

  test("should skip an archive that is not JSON", async () => {
    chesscom.get(archivePath(12)).reply(200, "<html>Just a moment...</html>");
    chesscom.get(archivePath(11)).reply(200, { games: [game(2)] });
    chesscom.get(archivePath(10)).reply(200, { games: [game(1)] });

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([2, 1]);
    expect(gamesBeforeGap).toEqual(0);
  });

  test("should report the gap nearest to the newest game", async () => {
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    chesscom.get(archivePath(11)).reply(500);
    chesscom.get(archivePath(10)).reply(500);

    expect(await fetchGames(60, "opponent", "blitz", "white")).toMatchObject({ gamesBeforeGap: 1 });
  });

  test("should return the games found so far when rate limited", async () => {
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    chesscom.get(archivePath(11)).reply(429);

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([6]);
    expect(gamesBeforeGap).toEqual(1);
  });

  test("should return the games found so far when out of time", async () => {
    const defaults = { ...timeouts };
    timeouts.chesscomGamesMs = 200;
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    stallRequestsTo(archive(11));

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white").finally(() =>
      Object.assign(timeouts, defaults),
    );

    expect(games.map((aGame) => aGame.end_time)).toEqual([6]);
    expect(gamesBeforeGap).toEqual(1);
  });

  test("should throw an upstream error when rate limited before any archive is fetched", async () => {
    chesscom.get(archivePath(12)).reply(429);

    await expect(fetchGames(60, "opponent", "blitz", "white")).rejects.toEqual(new UpstreamError("chesscom", 429));
  });

  test("should not report the player as missing when every archive is", async () => {
    for (const month of [12, 11, 10]) {
      chesscom.get(archivePath(month)).reply(404);
    }

    const error = await fetchGames(60, "opponent", "blitz", "white").catch((err) => err);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UpstreamError);
  });
});

describe("real games", () => {
  beforeEach(() => {
    chesscom
      .get("/pub/player/leanbeansteenmachine/games/archives")
      .reply(200, readJsonFixture("chesscom/archives.json"));
  });

  test("should return all matching games newest first", async () => {
    for (const month of ["2026/01", "2024/09", "2023/08"]) {
      chesscom
        .get(`/pub/player/leanbeansteenmachine/games/${month}`)
        .reply(200, readJsonFixture(`chesscom/games-${month.replace("/", "-")}.json`));
    }

    const games = await gamesFrom(60, "leanbeansteenmachine", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([1768324007, 1726599067, 1726171018, 1725873806, 1692104336]);
  });

  test("should stop fetching archives once there are enough games", async () => {
    chesscom
      .get("/pub/player/leanbeansteenmachine/games/2026/01")
      .reply(200, readJsonFixture("chesscom/games-2026-01.json"));
    chesscom
      .get("/pub/player/leanbeansteenmachine/games/2024/09")
      .reply(200, readJsonFixture("chesscom/games-2024-09.json"));

    const games = await gamesFrom(2, "leanbeansteenmachine", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([1768324007, 1726599067]);
  });
});
