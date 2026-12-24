import { analyseGame } from "@insights/analysis.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";

vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));
vi.mock("@site/engine/browser-engine.js", () => ({ createBrowserEngine: () => ({ stop: vi.fn() }) }));

const game = finishedGame("missedMate");
const payload = { game: { site: "lichess", side: game.side, export: toLichessExport(game) }, language: "en", tabId: 7 };

test("keeps the background script awake while a slow computer explains the game", async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const sendMessage = vi.fn(async () => {});
  const addListener = vi.fn();
  vi.stubGlobal("chrome", { runtime: { sendMessage, onMessage: { addListener } } });
  await import("@/offscreen/main.js");
  const [[listener]] = addListener.mock.calls;
  const { promise, reject } = Promise.withResolvers();
  analyseGame.mockImplementation((_, __, { onUpdate }) => {
    onUpdate({ phase: "explaining" });
    return promise;
  });

  const answer = new Promise((resolve) => listener({ action: "ANALYSE_FINISHED_GAME", payload }, {}, resolve));
  await vi.advanceTimersByTimeAsync(60_000);

  expect(sendMessage.mock.calls).toEqual(
    Array(4).fill([{ action: "POSTGAME_PROGRESS", tabId: 7, isExplaining: true }]),
  );
  reject(new Error("The engine was stopped"));
  await answer;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(sendMessage).toHaveBeenCalledTimes(4);
  vi.useRealTimers();
});
