import { vi } from "vitest";
import { analyseGame } from "@insights/analysis.js";
import { unpackAnswers } from "@insights/answers.js";
import { decodeGame } from "@insights/handoff.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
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

test("puts what Stockfish answered in the card's link, so that the website doesn't read the game again", async () => {
  const actual = await vi.importActual("@insights/analysis.js");
  analyseGame.mockImplementationOnce(actual.analyseGame);
  const read = recordedGame("chesscom-031");
  createBrowserEngine.mockReturnValueOnce({ ...recordedEngine(read), stop: vi.fn() });
  const { site, id, side, result, ending, players, moves } = read;
  const asked = { site, id, side, result, ending, players, moves: moves.map(({ san }) => san) };
  const { promise, resolve } = Promise.withResolvers();

  onMessage.tell(
    { action: "ANALYSE_FINISHED_GAME", payload: { game: asked, language: "en", page: GAME } },
    {},
    resolve,
  );

  const { hash } = new URL((await promise).address, "https://example.com");
  const carried = decodeGame({ site, id, hash });
  const known = unpackAnswers(carried, new URLSearchParams(hash.slice(1)).get("answers"));
  expect(hash).toContain("&card=stockfish&from=card&move=26&answers=");
  expect(Object.keys(known).length).toBeGreaterThan(read.positions.length);
});
