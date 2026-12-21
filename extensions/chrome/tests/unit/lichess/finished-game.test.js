import { vi } from "vitest";
import { fetchFinishedLichessGame, getLichessGameId, isLichessGameOver } from "@/lichess/finished-game.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";
import { loadPage } from "../page-fixtures.js";

const LOCATION = { pathname: "/game/abcd1234wxyz", origin: "https://lichess.org" };
const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const fetchGame = (signal = new AbortController().signal) =>
  fetchFinishedLichessGame({ location: LOCATION, opponentColour: "white" }, signal);

const addResult = (result) => (html) =>
  html.replace(
    "</main>",
    `<div class="result-wrap"><p class="result">${result}</p><p>Партия окончена</p></div></main>`,
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test.each([
  ["/game/abcd1234"],
  ["/game/abcd1234wxyz"],
  ["/game/abcd1234/black"],
  ["/abcd1234"],
  ["/abcd1234wxyz"],
  ["/abcd1234/white"],
])("reads the game's number from %s", (pathname) => {
  expect(getLichessGameId({ pathname })).toEqual("abcd1234");
});

test.each([["/"], ["/tv"], ["/tournament/abcd1234"], ["/training/daily"]])("finds no game at %s", (pathname) => {
  expect(getLichessGameId({ pathname })).toBeNull();
});

test("knows when a game is over, in any language, and ignores an aborted one", () => {
  expect(isLichessGameOver(loadPage("lichess-game.html"))).toBe(false);
  expect(isLichessGameOver(loadPage("lichess-game.html", addResult("0-1")))).toBe(true);
  expect(isLichessGameOver(loadPage("lichess-game.html", addResult("")))).toBe(false);
});

test("waits until Lichess says the game is finished", async () => {
  const game = toLichessExport(finishedGame("missedMate"));
  fetch
    .mockResolvedValueOnce(answer({}, 404))
    .mockResolvedValueOnce(answer({ ...game, status: "started" }))
    .mockResolvedValueOnce(answer(game));

  const finished = fetchGame();
  await vi.runAllTimersAsync();

  expect(await finished).toEqual({ site: "lichess", side: "black", export: game });
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[0][0]).toMatch(/^https:\/\/lichess\.org\/game\/export\/abcd1234\?clocks=true/);
});

test("stops at once when Lichess says it's busy", async () => {
  fetch.mockResolvedValue(answer({}, 429));

  const finished = fetchGame();
  await vi.runAllTimersAsync();

  expect(await finished).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("gives up after a while", async () => {
  fetch.mockResolvedValue(answer({}, 404));

  const finished = fetchGame();
  await vi.runAllTimersAsync();

  expect(await finished).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(5);
});

test("doesn't ask after the page is gone", async () => {
  const controller = new AbortController();
  const finished = fetchGame(controller.signal);
  controller.abort();
  await vi.runAllTimersAsync();

  expect(await finished).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
