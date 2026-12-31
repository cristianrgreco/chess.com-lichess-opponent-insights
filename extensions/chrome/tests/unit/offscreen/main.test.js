import { vi } from "vitest";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
import { readArrival } from "@site/game/arrival.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";
import { recordedEngine, recordedGame } from "../../../../../insights/tests/support/recorded-analysis.js";
import { createEvent } from "../chrome-event.js";

vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn(() => new Promise(() => {})) }));
vi.mock("@site/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));

const GAME = { tabId: 7, documentId: "game" };
const NEXT_GAME = { tabId: 7, documentId: "next game" };
const finished = finishedGame("closeWin");
const game = { site: "lichess", side: finished.side, export: toLichessExport(finished) };
const onMessage = createEvent();
const sendMessage = vi.fn(async () => {});

function startReading(page) {
  const engine = { stop: vi.fn() };
  createBrowserEngine.mockReturnValueOnce(engine);
  onMessage.tell({ action: "ANALYSE_FINISHED_GAME", payload: { game, language: "en", page } });
  const [, , { onUpdate }] = analyseGame.mock.lastCall;
  return { engine, onUpdate };
}

beforeAll(async () => {
  vi.stubGlobal("chrome", { ...chrome, runtime: { ...chrome.runtime, onMessage, sendMessage } });
  await import("@/offscreen/main.js");
});

test("stops and reports the reading of one page, and not of another in the same tab", () => {
  const left = startReading(GAME);
  const shown = startReading(NEXT_GAME);

  onMessage.tell({ action: "STOP_POSTGAME_ANALYSIS" }, { tab: { id: 7 }, documentId: "game" });

  expect(left.engine.stop).toHaveBeenCalled();
  expect(shown.engine.stop).not.toHaveBeenCalled();
  shown.onUpdate({ phase: "reading", read: 12, total: 40, done: 0, looked: 0 });
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ action: "POSTGAME_PROGRESS", page: NEXT_GAME, read: 12 }),
  );
});

test.each([
  ["one move", "chesscom-031", { isFromCard: true, focus: 26 }],
  ["a missed piece", "chesscom-010", { isFromCard: true, focus: null }],
  ["the whole game", "chesscom-077", { isFromCard: false, focus: null }],
])("the website finds what Stockfish answered in the link of a card about %s", async (_, id, expected) => {
  const actual = await vi.importActual("@insights/analysis.js");
  analyseGame.mockImplementationOnce(actual.analyseGame);
  const read = recordedGame(id);
  createBrowserEngine.mockReturnValueOnce({ ...recordedEngine(read), stop: vi.fn() });
  const { promise, resolve } = Promise.withResolvers();

  const payload = { game: { ...read, moves: read.moves.map(({ san }) => san) }, language: "en", page: GAME };
  onMessage.tell({ action: "ANALYSE_FINISHED_GAME", payload }, {}, resolve);

  const { hash } = new URL((await promise).address, "https://example.com");
  const arrival = readArrival({ site: read.site, id, hash });
  expect(arrival).toMatchObject(expected);
  expect(Object.keys(arrival.cardAnswers).length).toBeGreaterThan(read.positions.length);
});
