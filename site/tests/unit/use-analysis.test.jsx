import { act, renderHook } from "@testing-library/react";
import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { useAnalysis } from "@/hooks/useAnalysis.js";
import { stopReading } from "@/library/background-reading.js";
import { emptyLibrary, getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, readAnswers, saveAnalysis, saveAnswers } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { sendReport } from "@/usage/reports.js";
import { recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));
vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));
vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/storage/saved.js", async (original) => ({
  ...(await original()),
  readAnalysis: vi.fn(async () => undefined),
  readAnswers: vi.fn(async () => undefined),
  saveAnalysis: vi.fn(async () => {}),
  saveAnswers: vi.fn(async () => {}),
}));

const GAME = recordedGame("chesscom-031");
const TURN = { ply: 26, isTurn: true };
const STORY = { phase: "explaining", hook: null, moments: [TURN] };
const ENDED = { ...STORY, phase: "complete" };
const READING = { phase: "reading", read: 0, chances: [] };
const RECALLING = { phase: "recalling" };
const ANSWERS = { "10 fen": { cp: 20 } };
const TIME = expect.any(Number);

let analysis;
beforeEach(() => {
  stopReading();
  emptyLibrary();
  createBrowserEngine.mockReturnValue({ evaluate: vi.fn(async () => ANSWERS["10 fen"]), stop: vi.fn() });
  analyseGame.mockReset().mockImplementation((game, engine, { onUpdate }) => {
    const { promise, resolve, reject } = Promise.withResolvers();
    analysis = {
      ask: () => engine.evaluate("fen", 10),
      report: onUpdate,
      showStory: () => onUpdate(STORY),
      finish: () => resolve(ENDED),
      fail: (err = new Error("blocked")) => reject(err),
    };
    return promise;
  });
});
afterEach(() => vi.restoreAllMocks());

const know = (known) => updateLibrary({ stories: new Map([[keyOf(GAME), known]]) });
const list = () => updateLibrary({ lists: { chesscom: { games: [GAME], next: null } } });
const known = () => getLibrary().stories.get(keyOf(GAME));

function open(card = {}) {
  const states = [];
  const page = renderHook(() => states.push(useAnalysis(GAME, { startsWithHook: false, ...card }).analysis));
  return { ...page, states, latest: () => states.at(-1) };
}
const isAnalysing = () => act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledOnce()));
async function start(card) {
  const page = open(card);
  await isAnalysing();
  return page;
}
const show = (state) =>
  act(async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
    document.dispatchEvent(new Event("visibilitychange"));
  });
const reports = () => sendReport.mock.calls.map(([{ type, ms, storyMs, leftMs }]) => ({ type, ms, storyMs, leftMs }));

test("counts a player who leaves before the story, and how long they stayed", async () => {
  const page = await start();

  page.unmount();

  expect(reports()).toEqual([{ type: "analysis", ms: null, storyMs: null, leftMs: TIME }]);
});

test("keeps the story's time when the tab is hidden before the end, and counts the game once", async () => {
  await start();
  act(() => analysis.showStory());

  await show("hidden");
  expect(reports()).toEqual([{ type: "analysis", ms: null, storyMs: TIME, leftMs: TIME }]);

  await show("visible");
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(2)));
  await show("hidden");
  await show("visible");
  await act(() => vi.waitFor(() => expect(analyseGame).toHaveBeenCalledTimes(3)));
  await act(async () => analysis.finish());
  expect(reports()).toHaveLength(1);
});

test("doesn't count leaving once the analysis has ended", async () => {
  const page = await start();
  act(() => analysis.showStory());
  await act(async () => analysis.finish());

  page.unmount();

  expect(reports()).toEqual([{ type: "analysis", ms: TIME, storyMs: TIME, leftMs: null }]);
});

test("doesn't count leaving once the analysis has failed", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  const page = await start();
  await act(async () => analysis.fail());

  page.unmount();

  expect(reports().filter(({ type }) => type === "analysis")).toEqual([
    { type: "analysis", ms: null, storyMs: null, leftMs: null },
  ]);
});

test.each([
  ["the engine can't start", new Error("blocked"), { phase: "failed", problem: "engine" }, [["problem_engine"]]],
  ["Stockfish can't be downloaded", new DownloadError("dropped"), { phase: "failed", problem: "download" }, []],
])("says that %s, and counts only the browsers that can't run it", async (_, err, expected, counted) => {
  vi.spyOn(console, "error").mockReturnValue();
  const { latest } = await start();

  await act(async () => analysis.fail(err));

  expect(latest()).toEqual(expected);
  expect(countUse.mock.calls).toEqual(counted);
});

describe("a game that was read before", () => {
  test("is shown from the first frame when the library has its story, then goes on with the rest", async () => {
    know(STORY);
    const { states, latest } = await start();
    act(() => analysis.report({ phase: "reading", read: 5, chances: [] }));
    expect(states.every((state) => state === STORY)).toBe(true);

    await act(async () => analysis.finish());

    expect(latest()).toEqual(ENDED);
    expect(reports()).toEqual([]);
  });

  test("is shown from the first frame when all of it is known, without Stockfish", () => {
    know(ENDED);

    expect(open().states).toEqual([ENDED]);
    expect(createBrowserEngine).not.toHaveBeenCalled();
  });

  test("is looked for in the browser before the page says that it's reading", async () => {
    readAnalysis.mockResolvedValueOnce(ENDED);
    const { states } = open();

    await act(async () => {});

    expect(states).toEqual([RECALLING, ENDED]);
    expect(known()).toEqual(ENDED);
    expect(analyseGame).not.toHaveBeenCalled();
  });

  test.each([
    ["the engine fails", new Error("blocked")],
    ["Stockfish can't be downloaded", new DownloadError("Failed to fetch")],
  ])("keeps its story when %s, without saying that everything is explained", async (_, err) => {
    vi.spyOn(console, "error").mockReturnValue();
    know(STORY);
    const { latest } = await start();

    await act(async () => analysis.fail(err));

    expect(latest()).toEqual({ ...STORY, phase: "interrupted" });
  });
});

test("says that it's reading a listed game from the first frame, because the library would know its story", async () => {
  list();

  expect((await start()).states[0]).toEqual(READING);
});

test("says that it's reading a game once the browser doesn't have it", async () => {
  expect((await start()).states).toEqual([RECALLING, READING]);
});

describe("a card's link", () => {
  const ON_CARD = { ply: 24, isOnCard: true };
  const HOOK = { kind: "missedPiece", ply: 24 };

  test.each([
    ["the story has the card's move", { focus: TURN.ply }, STORY],
    ["the card's move was explained before", { startsWithHook: true }, { ...STORY, hook: HOOK, moments: [ON_CARD] }],
    ["the card was about the whole game", { startsWithHook: true }, STORY],
  ])("shows a known story at once when %s", async (_, card, story) => {
    know(story);

    expect((await start(card)).states[0]).toBe(story);
  });

  test.each([
    ["names", { focus: 24 }, ENDED],
    ["was about", { startsWithHook: true }, { ...ENDED, hook: HOOK }],
  ])("reads the move that it %s first, rather than open on another one", async (_, card, whole) => {
    know(whole);
    const { states } = await start(card);

    expect(states).toEqual([RECALLING, READING]);
    expect(analyseGame).toHaveBeenCalledWith(GAME, expect.anything(), expect.objectContaining(card));
  });
});

describe("leaving a game", () => {
  test("keeps its story as soon as there is one, for the list", async () => {
    await start();
    await analysis.ask();
    act(() => analysis.showStory());

    expect(known()).toBe(STORY);
    expect(saveAnalysis).toHaveBeenCalledExactlyOnceWith(GAME, STORY);
    expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(GAME, ANSWERS);
  });

  test("keeps the moves explained since the story", async () => {
    const more = { ...STORY, moments: [{ ply: 24 }, TURN] };
    const page = await start();
    act(() => analysis.showStory());
    act(() => analysis.report(more));

    page.unmount();

    expect(known()).toBe(more);
    expect(saveAnalysis).toHaveBeenLastCalledWith(GAME, more);
  });

  test("before its story keeps only the engine's answers", async () => {
    const page = await start();
    await analysis.ask();

    page.unmount();

    expect(known()).toBeUndefined();
    expect(saveAnalysis).not.toHaveBeenCalled();
    expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(GAME, ANSWERS);
  });

  test("goes on from those answers later, and counts the game only the first time", async () => {
    readAnswers.mockResolvedValueOnce(ANSWERS);
    const page = await start();
    expect(analyseGame.mock.lastCall[1].answers).toEqual(ANSWERS);
    act(() => analysis.showStory());
    await act(async () => analysis.finish());

    page.unmount();

    expect(saveAnalysis).toHaveBeenLastCalledWith(GAME, ENDED);
    expect(reports()).toEqual([]);
  });
});
