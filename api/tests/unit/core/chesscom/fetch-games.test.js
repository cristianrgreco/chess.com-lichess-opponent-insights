import nock from "nock";
import { fetchGames } from "@/core/chesscom/fetch-games.js";
import { UpstreamError } from "@/core/upstream.js";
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

test("should return the last X games", async () => {
  const games = [game(1), game(2), game(3)];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await fetchGames(3, "opponent", "blitz", "white")).toEqual([games[2], games[1], games[0]]);
});

test("should match the player's username case insensitively", async () => {
  const games = [game(1, { username: "Opponent" })];
  chesscom.get("/pub/player/OPPONENT/games/archives").reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await fetchGames(3, "OPPONENT", "blitz", "white")).toEqual(games);
});

test("should fetch archives newest first until X games are found, returning games newest first", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11), archive(12)] });
  chesscom.get("/pub/player/opponent/games/2024/12").reply(200, { games: [game(5), game(6)] });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(3), game(4)] });

  const games = await fetchGames(3, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual([6, 5, 4]);
});

test("should fetch all archives if there are fewer than X games", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10), archive(11)] });
  chesscom.get("/pub/player/opponent/games/2024/11").reply(200, { games: [game(2)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games: [game(1)] });

  const games = await fetchGames(60, "opponent", "blitz", "white");

  expect(games.map((aGame) => aGame.end_time)).toEqual([2, 1]);
});

test("should only return games of the game type", async () => {
  const games = [game(1, { gameType: "rapid" }), game(2), game(3, { gameType: "bullet" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await fetchGames(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should only return games the player played as the colour", async () => {
  const games = [game(1, { colour: "black" }), game(2), game(3, { colour: "black" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await fetchGames(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should not return chess variants", async () => {
  const games = [game(1, { rules: "chess960" }), game(2), game(3, { rules: "crazyhouse" })];
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, { games });

  expect(await fetchGames(3, "opponent", "blitz", "white")).toEqual([games[1]]);
});

test("should handle a player with no archives", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [] });

  expect(await fetchGames(3, "opponent", "blitz", "white")).toEqual([]);
});

test("should handle an archive without games", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(200, {});

  expect(await fetchGames(3, "opponent", "blitz", "white")).toEqual([]);
});

test("should throw an upstream error when the player does not exist", async () => {
  chesscom.get(ARCHIVES).reply(404, { code: 0, message: "User not found." });

  await expect(fetchGames(3, "opponent", "blitz", "white")).rejects.toEqual(new UpstreamError("chesscom", 404));
});

test("should throw an upstream error when an archive cannot be fetched", async () => {
  chesscom.get(ARCHIVES).reply(200, { archives: [archive(10)] });
  chesscom.get("/pub/player/opponent/games/2024/10").reply(429);

  await expect(fetchGames(3, "opponent", "blitz", "white")).rejects.toMatchObject({ status: 429 });
});

describe("real games", () => {
  // The latest 3 archives: 2023/08, 2024/09 and 2026/01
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

    const games = await fetchGames(60, "leanbeansteenmachine", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([1768324007, 1726599067, 1726171018, 1725873806, 1692104336]);
  });

  test("should stop fetching archives once there are enough games", async () => {
    chesscom
      .get("/pub/player/leanbeansteenmachine/games/2026/01")
      .reply(200, readJsonFixture("chesscom/games-2026-01.json"));
    chesscom
      .get("/pub/player/leanbeansteenmachine/games/2024/09")
      .reply(200, readJsonFixture("chesscom/games-2024-09.json"));

    const games = await fetchGames(2, "leanbeansteenmachine", "blitz", "white");

    expect(games.map((aGame) => aGame.end_time)).toEqual([1768324007, 1726599067]);
  });
});
