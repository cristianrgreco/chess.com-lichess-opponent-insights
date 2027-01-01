import { vi } from "vitest";
import {
  fetchFinishedLichessGame,
  getLichessGameId,
  hasFinishedWithEnoughMoves,
  isLichessGameOver,
} from "@/lichess/finished-game.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";
import { loadPage } from "../page-fixtures.js";

const LOCATION = { pathname: "/game/abcd1234wxyz", origin: "https://lichess.org" };
const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const fetchGame = (signal = new AbortController().signal) =>
  fetchFinishedLichessGame({ location: LOCATION, opponentColour: "white" }, signal);
const addressesAsked = () => fetch.mock.calls.map(([address]) => address);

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

describe("knowing from the page that a finished game will have a card", () => {
  const STATUS = '<section class="status">Мат • Белые победили</section></section>';
  const describe = (html, result) =>
    html.replace("</head>", `<meta property="og:description" content="White played Black. ${result}." /></head>`);
  const finishWith = (result) => (html) => describe(html.replace("</section>", STATUS), result);

  test.each([
    ["White won by checkmate after 34 moves", true],
    ["Game is a draw after 6 moves", true],
    ["White won by checkmate after 5 moves", false],
    ["Game aborted after 1 move", false],
    ["Game ended", false],
  ])("%s: %s", (result, expected) => {
    expect(hasFinishedWithEnoughMoves(loadPage("lichess-game.html", finishWith(result)))).toBe(expected);
  });

  test("never while the game is on, or without a description", () => {
    const isOn = (html) => describe(html, "Game is still ongoing after 34 moves");

    expect(hasFinishedWithEnoughMoves(loadPage("lichess-game.html", isOn))).toBe(false);
    expect(
      hasFinishedWithEnoughMoves(loadPage("lichess-game.html", (html) => html.replace("</section>", STATUS))),
    ).toBe(false);
  });
});

test("asks at once", async () => {
  const game = toLichessExport(finishedGame("missedMate"));
  fetch.mockResolvedValue(answer(game));

  const finished = fetchGame();
  await vi.advanceTimersByTimeAsync(0);

  expect(await finished).toEqual({ site: "lichess", side: "black", export: game });
});

test("waits until Lichess says the game is finished, without asking for the same address twice", async () => {
  const game = toLichessExport(finishedGame("missedMate"));
  fetch
    .mockResolvedValueOnce(answer({}, 404))
    .mockResolvedValueOnce(answer({ ...game, status: "started" }))
    .mockResolvedValueOnce(answer(game));

  const finished = fetchGame();
  await vi.runAllTimersAsync();

  expect(await finished).toEqual({ site: "lichess", side: "black", export: game });
  expect(new Set(addressesAsked()).size).toBe(3);
  for (const address of addressesAsked()) {
    expect(address).toMatch(/^https:\/\/lichess\.org\/game\/export\/abcd1234\?clocks=true/);
  }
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
  expect(fetch).toHaveBeenCalledTimes(4);
});

test("gives up on an answer that never comes", async () => {
  const limit = new AbortController();
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
  fetch.mockImplementation(
    (address, { signal }) =>
      new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
  );

  const finished = fetchGame();
  await vi.runAllTimersAsync();
  limit.abort(new Error("Too slow"));

  await expect(finished).rejects.toThrow("Too slow");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("gives no game to a page that went away while Lichess was answering", async () => {
  const controller = new AbortController();
  fetch.mockImplementation(async () => {
    controller.abort();
    return answer(toLichessExport(finishedGame("missedMate")));
  });

  const finished = fetchGame(controller.signal);
  await vi.runAllTimersAsync();

  expect(await finished).toBeNull();
});

test("doesn't ask after the page is gone", async () => {
  const controller = new AbortController();
  const finished = fetchGame(controller.signal);
  controller.abort();
  await vi.runAllTimersAsync();

  expect(await finished).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
