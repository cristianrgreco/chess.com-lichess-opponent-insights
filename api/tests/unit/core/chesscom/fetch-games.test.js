import nock from "nock";
import { ENOUGH_GAMES, FEWEST_GAMES } from "@/core/analytics.js";
import { archiveOf, ARCHIVES_BEFORE_SETTLING, fetchGames, MAX_ARCHIVES } from "@/core/chesscom/fetch-games.js";
import { timeouts, UpstreamError } from "@/core/upstream.js";
import { builtSecondsAgo, createGame } from "../../../support/chesscom.js";
import { stallFetch } from "../../../support/stall-fetch.js";

const ARCHIVES = "/pub/player/opponent/games/archives";
const archive = (month) => `https://api.chess.com/pub/player/opponent/games/2024/${month}`;

let chesscom;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2024-12-15T12:00:00Z") });
  chesscom = nock("https://api.chess.com").defaultReplyHeaders(builtSecondsAgo(0));
});

afterEach(() => {
  expect(chesscom.isDone()).toBe(true);
  vi.useRealTimers();
});

const game = (endTime, options = {}) => createGame({ endTime, ...options });

const gamesFrom = async (...args) => (await fetchGames(...args)).games;

test("should only ask for this month when it has the last X games", async () => {
  const games = [game(1), game(2), game(3)];
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[2], games[1], games[0]]);
});

test("should match the player's username case insensitively", async () => {
  const games = [game(1, { username: "Opponent" })];
  chesscom.get("/pub/player/OPPONENT/games/archives").reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  expect(await gamesFrom(3, "OPPONENT", "blitz", "white")).toEqual(games);
});

test("should ask for this month as Chess.com lists it, so that it isn't read twice", async () => {
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [game(1)] });
  chesscom.get("/pub/player/Opponent/games/archives").reply(200, { archives: [archive(12)] });

  expect(await gamesFrom(3, "Opponent", "blitz", "white")).toHaveLength(1);
});

test.each([
  ["2025-01-01T07:59:59Z", "2024/12"],
  ["2025-01-01T08:00:00Z", "2025/01"],
  ["2024-07-01T06:59:59Z", "2024/06"],
  ["2024-07-01T07:00:00Z", "2024/07"],
])("should begin a month at midnight in California, as Chess.com does (%s)", (time, month) => {
  expect(archiveOf("Opponent", new Date(time))).toEqual(`https://api.chess.com/pub/player/opponent/games/${month}`);
});

test("should fetch archives newest first until X games are found, returning games newest first", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11), archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [game(5), game(6)] });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(3), game(4)] });

  const { games, gamesBeforeGap } = await fetchGames(3, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual([6, 5, 4]);
  expect(gamesBeforeGap).toEqual(4);
});

test("should fetch all archives if there are fewer than X games, even if none are from this month", async () => {
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [] });
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11)] });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(2)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games: [game(1)] });

  const games = await gamesFrom(60, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual([2, 1]);
});

test("should only return games of the game type", async () => {
  const games = [game(1, { gameType: "rapid" }), game(2), game(3, { gameType: "bullet" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should only return games the player played as the colour", async () => {
  const games = [game(1, { colour: "black" }), game(2), game(3, { colour: "black" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should leave out games that neither side played under the player's name", async () => {
  const games = [game(1, { username: "old-name" }), game(2, { username: "old-name", colour: "black" }), game(3)];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  const { gamesInBothColours } = await fetchGames(3, "opponent", "blitz", "black");

  expect(gamesInBothColours).toEqual([games[2]]);
});

test("should leave out aborted games, which nobody drew", async () => {
  const games = [game(1), game(2, { result: "aborted" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  const answer = await fetchGames(3, "opponent", "blitz", "white");

  expect(answer.games).toEqual([games[0]]);
  expect(answer.gamesInBothColours).toEqual([games[0]]);
});

test("should not return chess variants", async () => {
  const games = [game(1, { rules: "chess960" }), game(2), game(3, { rules: "crazyhouse" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should also return every game of the game type in the months read, whatever the colour, newest first", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11), archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, {
    games: [
      game(5),
      game(6, { colour: "black" }),
      game(7),
      game(8, { gameType: "rapid" }),
      game(9, { rules: "chess960" }),
    ],
  });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(2), game(3, { colour: "black" })] });

  const { games, gamesInBothColours } = await fetchGames(3, "opponent", "blitz", "white");

  expect(gamesInBothColours.map((aGame) => aGame.end_time)).toEqual([7, 6, 5, 3, 2]);
  expect(games.map((aGame) => aGame.end_time)).toEqual([7, 5, 2]);
});

test("should handle a player with no archives", async () => {
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [] });
  chesscom.get(ARCHIVES).reply(200, { archives: [] });

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([]);
});

test("should handle an archive without games", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, {});

  expect(await gamesFrom(3, "opponent", "blitz", "white")).toEqual([]);
});

test("should throw an upstream error when the player does not exist", async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  chesscom.get("/pub/player/opponent/games/2024/12").reply(404, { code: 0, message: "User not found." });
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

describe("when older months would add little", () => {
  const NEWEST = 12;
  const gamesOf = (month, count, options) =>
    Array.from({ length: count }, (_, i) => game(month * 1000 + i, { result: i % 2 ? "win" : "resigned", ...options }));

  function mockMonths(...months) {
    if (months.length > 1) chesscom.get(ARCHIVES).reply(200, { archives: [7, 8, 9, 10, 11, NEWEST].map(archive) });
    for (const [i, games] of months.entries()) {
      chesscom.get(`/pub/player/opponent/games/2024/${NEWEST - i}`).reply(200, { games });
    }
  }

  test("should settle for fewer games from the third month", async () => {
    mockMonths(gamesOf(12, ENOUGH_GAMES), gamesOf(11, 1), gamesOf(10, 1));

    expect(await gamesFrom(64, "opponent", "blitz", "white")).toHaveLength(ENOUGH_GAMES + 2);
    expect(ARCHIVES_BEFORE_SETTLING).toEqual(3);
  });

  test("should not count a month without games as one of the three", async () => {
    chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [] });
    chesscom.get(ARCHIVES).reply(200, { archives: [9, 10, 11].map(archive) });
    for (const [month, count] of [
      [11, ENOUGH_GAMES],
      [10, 1],
      [9, 1],
    ]) {
      chesscom.get(`/pub/player/opponent/games/2024/${month}`).reply(200, { games: gamesOf(month, count) });
    }

    expect(await gamesFrom(64, "opponent", "blitz", "white")).toHaveLength(ENOUGH_GAMES + 2);
  });

  test("should read on after the third month until there are enough games of the colour", async () => {
    mockMonths(gamesOf(12, ENOUGH_GAMES - 2), gamesOf(11, 1), gamesOf(10, 30, { colour: "black" }), [], gamesOf(8, 1));

    expect(await gamesFrom(64, "opponent", "blitz", "white")).toHaveLength(ENOUGH_GAMES);
  });

  test("should stop once it has every rated game of the player, in either colour", async () => {
    mockMonths(
      [...gamesOf(12, FEWEST_GAMES - 3), ...gamesOf(12, 3, { rated: false })],
      gamesOf(11, 2, { colour: "black" }),
    );

    const { games, gamesInBothColours, gamesBeforeGap } = await fetchGames(
      64,
      "opponent",
      "blitz",
      "white",
      FEWEST_GAMES - 1,
    );

    expect(games).toHaveLength(FEWEST_GAMES);
    expect(gamesInBothColours).toHaveLength(FEWEST_GAMES + 2);
    expect(gamesBeforeGap).toEqual(FEWEST_GAMES + 2);
  });

  test("should look for casual games when the rated ones are too few to say much", async () => {
    mockMonths([], gamesOf(11, FEWEST_GAMES - 1, { rated: false }), gamesOf(10, 1, { rated: false }));

    expect(await gamesFrom(64, "opponent", "blitz", "white", 0)).toHaveLength(FEWEST_GAMES);
  });

  test("should still know that the newest games can be missing when it stops early", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    chesscom
      .get("/pub/player/opponent/games/2024/12")
      .reply(200, { games: gamesOf(12, FEWEST_GAMES) }, builtSecondsAgo(300));

    expect(await fetchGames(64, "opponent", "blitz", "white", FEWEST_GAMES)).toMatchObject({ gamesBeforeGap: 0 });
  });

  test("should know that a streak is whole when no month is left to read", async () => {
    chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });
    chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: gamesOf(12, 2) });

    expect(await fetchGames(64, "opponent", "blitz", "white", 2)).toMatchObject({ gamesBeforeGap: Infinity });
  });
});

describe("when Chess.com answers with a month that it built earlier", () => {
  test.each([
    ["no game can have ended since", builtSecondsAgo(10), Infinity],
    ["a short game can have ended since", builtSecondsAgo(11), 0],
    ["it does not say when", { "Last-Modified": "" }, 0],
    [
      "it was built when asked for, in the format that Chess.com writes",
      { Date: "Sun, 27 Dec 2026 22:15:57 GMT", "Last-Modified": "Sunday, 27-Dec-2026 22:15:56 GMT+0000" },
      Infinity,
    ],
  ])("should say whether the newest games can be missing when %s", async (_, headers, gamesBeforeGap) => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [game(1)] }, headers);
    chesscom.get(ARCHIVES).reply(200, { archives: [archive(12)] });

    expect(await fetchGames(60, "opponent", "blitz", "white")).toMatchObject({ gamesBeforeGap });
  });

  test("should not mind the age of the months before the newest", async () => {
    chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [game(2)] });
    chesscom.get(ARCHIVES).reply(200, { archives: [archive(11), archive(12)] });
    chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(1)] }, builtSecondsAgo(90_000));

    expect(await fetchGames(60, "opponent", "blitz", "white")).toMatchObject({ gamesBeforeGap: Infinity });
  });

  test("should not trust an old answer without games for this month", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [] }, builtSecondsAgo(90_000));
    chesscom.get(ARCHIVES).reply(200, { archives: [archive(11), archive(12)] });
    chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(1)] });

    expect(await fetchGames(60, "opponent", "blitz", "white")).toMatchObject({ gamesBeforeGap: 0 });
  });

  test("should mind the age of last month when they have not played this month", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [] });
    chesscom.get(ARCHIVES).reply(200, { archives: [archive(11)] });
    chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(1)] }, builtSecondsAgo(300));

    expect(await fetchGames(60, "opponent", "blitz", "white")).toMatchObject({ gamesBeforeGap: 0 });
  });
});

describe("when archives cannot be fetched", () => {
  const archivePath = (month) => `/pub/player/opponent/games/2024/${month}`;

  const listArchives = () => chesscom.get(ARCHIVES).reply(200, { archives: [10, 11, 12].map(archive) });

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  test.each([404, 410, 500, 503])("should skip an archive that responds with a %i", async (status) => {
    listArchives();
    chesscom.get(archivePath(12)).reply(200, { games: [game(5), game(6), game(7, { colour: "black" })] });
    chesscom.get(archivePath(11)).reply(status, { code: 0, message: "An internal error has occurred." });
    chesscom.get(archivePath(10)).reply(200, { games: [game(1)] });

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([6, 5, 1]);
    expect(gamesBeforeGap).toEqual(3);
  });

  test("should skip an archive that is not JSON", async () => {
    listArchives();
    chesscom.get(archivePath(12)).reply(200, "<html>Just a moment...</html>");
    chesscom.get(archivePath(11)).reply(200, { games: [game(2)] });
    chesscom.get(archivePath(10)).reply(200, { games: [game(1)] });

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([2, 1]);
    expect(gamesBeforeGap).toEqual(0);
  });

  test("should report the gap nearest to the newest game", async () => {
    listArchives();
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    chesscom.get(archivePath(11)).reply(500);
    chesscom.get(archivePath(10)).reply(500);

    expect(await fetchGames(60, "opponent", "blitz", "white")).toMatchObject({ gamesBeforeGap: 1 });
  });

  test("should return the games found so far when rate limited", async () => {
    listArchives();
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    chesscom.get(archivePath(11)).reply(429);

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([6]);
    expect(gamesBeforeGap).toEqual(1);
  });

  test("should return the games found so far when out of time", async () => {
    timeouts.chesscomGamesMs = 200;
    listArchives();
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    stallFetch((url) => url === archive(11));

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([6]);
    expect(gamesBeforeGap).toEqual(1);
  });

  test("should throw an upstream error when rate limited before any archive is fetched", async () => {
    chesscom.get(archivePath(12)).reply(429);

    await expect(fetchGames(60, "opponent", "blitz", "white")).rejects.toEqual(new UpstreamError("chesscom", 429));
  });

  test("should not report the player as missing when every archive is", async () => {
    listArchives();
    for (const month of [12, 11, 10]) {
      chesscom.get(archivePath(month)).reply(404);
    }

    const error = await fetchGames(60, "opponent", "blitz", "white").catch((err) => err);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UpstreamError);
  });

  test("should return the games found so far when Chess.com does not list the other months", async () => {
    chesscom.get(archivePath(12)).reply(200, { games: [game(6)] });
    chesscom.get(ARCHIVES).reply(500);

    const { games, gamesBeforeGap } = await fetchGames(60, "opponent", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([6]);
    expect(gamesBeforeGap).toEqual(1);
  });

  test("should throw an upstream error when Chess.com does not list the months and there are no games of the colour yet", async () => {
    chesscom.get(archivePath(12)).reply(200, { games: [game(6, { colour: "black" })] });
    chesscom.get(ARCHIVES).reply(500);

    await expect(fetchGames(60, "opponent", "blitz", "white")).rejects.toEqual(new UpstreamError("chesscom", 500));
  });
});
