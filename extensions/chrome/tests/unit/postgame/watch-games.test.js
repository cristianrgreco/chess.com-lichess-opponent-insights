import { vi } from "vitest";
import { watchGames } from "@/postgame/watch-games.js";

let listeners;
let sendMessage;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.className = "";
  document.body.innerHTML = "";
  listeners = [];
  sendMessage = vi.fn(async () => {});
  const runtime = { id: "extension", sendMessage, onMessage: { addListener: (listener) => listeners.push(listener) } };
  vi.stubGlobal("chrome", { ...chrome, runtime });
});
afterEach(() => vi.useRealTimers());

const watch = (hostname) => watchGames({ document, location: { hostname } });
function isGameOn() {
  const answer = vi.fn();
  listeners.forEach((listener) => listener({ action: "IS_GAME_ON" }, {}, answer));
  return answer.mock.calls[0][0];
}

test("says whether a game is on, on a Chess.com page without a panel", () => {
  watch("www.chess.com");
  expect(isGameOn()).toBe(false);

  document.body.innerHTML = '<div class="resign-button-component"></div>';

  expect(isGameOn()).toBe(true);
});

test("says whether a game is on, on a Lichess page without a panel", () => {
  document.body.className = "playing";
  watch("lichess.org");
  expect(isGameOn()).toBe(true);

  document.body.innerHTML = '<div class="result-wrap"><p class="result">1-0</p></div>';

  expect(isGameOn()).toBe(false);
});

test("stops an analysis once, as soon as a game starts", () => {
  watch("www.chess.com");
  vi.advanceTimersByTime(1000);
  expect(sendMessage).not.toHaveBeenCalled();

  document.body.innerHTML = '<div class="draw-button-component"></div>';
  vi.advanceTimersByTime(1000);

  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ action: "STOP_POSTGAME_ANALYSIS" });
});
