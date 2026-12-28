import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine, readingCapacity } from "@/engine/browser-engine.js";
import { download, DownloadError } from "@/engine/download.js";
import { recall } from "@/library/analyses.js";
import { holdReading, readAgain, readInBackground, startBatch, stopReading } from "@/library/background-reading.js";
import { emptyLibrary, getLibrary, sharesRead, updateLibrary } from "@/library/store.js";
import { keyOf, readAnalysis, readAnswers, saveAnalysis, saveAnswers } from "@/storage/saved.js";
import { reportError } from "@/usage/usage.js";

vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));
vi.mock("@/usage/usage.js", () => ({ reportError: vi.fn() }));
vi.mock("@/engine/browser-engine.js", () => ({
  createBrowserEngine: vi.fn(),
  readingCapacity: vi.fn(),
}));
vi.mock("@/storage/saved.js", async (original) => ({
  ...(await original()),
  readAnalysis: vi.fn(async () => undefined),
  readAnswers: vi.fn(async () => undefined),
  saveAnalysis: vi.fn(async () => {}),
  saveAnswers: vi.fn(async () => {}),
}));

const game = (id, playedAt, result = "lost", length = 20) => ({
  site: "lichess",
  id,
  side: "white",
  result,
  moves: Array(length).fill({ uci: "e2e4" }),
  playedAt,
});
const storyOf = ({ id }) => ({ phase: "explaining", story: { kind: id } });
async function tellStory(read, _, { onUpdate }) {
  onUpdate(storyOf(read));
  return { ...storyOf(read), phase: "complete" };
}
const engine = { evaluate: vi.fn(), stop: vi.fn() };
let isVisible;

const openWith = (...games) => updateLibrary({ lists: { lichess: { games, next: null } } });
const readIds = () => analyseGame.mock.calls.map(([{ id }]) => id).join("");
const isDone = (...games) =>
  vi.waitFor(() => expect([...getLibrary().stories.keys()].toSorted()).toEqual(games.map(keyOf).toSorted()));

function show(isShowing) {
  isVisible = isShowing;
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  stopReading();
  emptyLibrary();
  isVisible = true;
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => (isVisible ? "visible" : "hidden"));
  createBrowserEngine.mockReturnValue(engine);
  readingCapacity.mockReturnValue({ workers: 2, games: 1 });
  analyseGame.mockImplementation(tellStory);
});

test("reads lost games first, then the newest, and saves each story", async () => {
  const [won, old, lost, short] = [game("w", 9, "won"), game("o", 1), game("l", 5), game("s", 8, "lost", 9)];
  openWith(won, short, lost, old);

  await readInBackground();

  expect(readIds()).toEqual("low");
  expect(getLibrary().stories.get(keyOf(lost))).toEqual(storyOf(lost));
  expect(saveAnalysis.mock.calls).toEqual([lost, old, won].map((read) => [read, storyOf(read)]));
  expect(saveAnswers).toHaveBeenCalledTimes(3);
  expect(getLibrary().beingRead.size).toBe(0);
  expect(engine.stop).toHaveBeenCalled();
});

describe("the lock that keeps two tabs from reading at once", () => {
  const answerLocks = (request) => vi.stubGlobal("navigator", { ...navigator, locks: { request } });
  afterEach(() => vi.unstubAllGlobals());

  test("isn't needed, because a browser that blocks cookies refuses it", async () => {
    answerLocks(async () => {
      throw new DOMException("The request was denied.", "SecurityError");
    });
    openWith(game("a", 1), game("b", 2));

    await readInBackground();

    expect(readIds()).toEqual("ba");
    expect(getLibrary().engineProblem).toBeNull();
  });

  test("isn't taken for refused when it's the engine that fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answerLocks((name, options, read) => read());
    analyseGame.mockRejectedValue(new Error("No engine"));
    openWith(game("a", 1));

    await readInBackground();

    expect(readIds()).toEqual("a");
    expect(getLibrary().engineProblem).toEqual("engine");
  });
});

test("doesn't ask the engine about a game that was read before", async () => {
  const known = game("k", 1);
  openWith(known);
  readAnalysis.mockResolvedValueOnce(storyOf(known));

  await readInBackground();

  expect(getLibrary().stories.get(keyOf(known))).toEqual(storyOf(known));
  expect(analyseGame).not.toHaveBeenCalled();
});

test("doesn't start the engine when there's nothing to read", async () => {
  openWith(game("s", 1, "lost", 9));

  await readInBackground();

  expect(createBrowserEngine).not.toHaveBeenCalled();
});

test("makes way for the game that's open, and goes on once every hold is released", async () => {
  const [first, second] = [game("f", 2), game("s", 1)];
  openWith(first, second);
  analyseGame.mockReturnValueOnce(new Promise(() => {}));
  const stopped = readInBackground();
  await vi.waitFor(() => expect(readIds()).toEqual("f"));
  expect(getLibrary().beingRead).toEqual(new Set([keyOf(first)]));

  const [release, releaseOther] = [holdReading(), holdReading()];
  await stopped;
  expect(engine.stop).toHaveBeenCalled();
  expect(getLibrary()).toMatchObject({ engineProblem: null, beingRead: new Set() });

  release();
  release();
  expect(readIds()).toEqual("f");
  releaseOther();
  await isDone(first, second);
  expect(readIds()).toEqual("ffs");
});

test("only reads while the tab can be seen", async () => {
  const unread = game("u", 1);
  openWith(unread);
  show(false);
  await readInBackground();
  expect(createBrowserEngine).not.toHaveBeenCalled();

  show(true);
  await isDone(unread);
});

test("gives up when the engine fails, and says so", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  openWith(game("f", 2), game("s", 1));
  const failure = new Error("The engine couldn't start");
  analyseGame.mockRejectedValue(failure);

  await readInBackground();
  await readInBackground();

  expect(getLibrary()).toMatchObject({ engineProblem: "engine", beingRead: new Set() });
  expect(readIds()).toEqual("f");
  expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
});

describe("when Stockfish can't be downloaded", () => {
  const unread = game("u", 1);
  beforeEach(async () => {
    download.set({ share: null, isReady: false });
    vi.spyOn(console, "error").mockImplementation(() => {});
    openWith(unread);
    analyseGame.mockRejectedValueOnce(new DownloadError("Failed to fetch"));
    await readInBackground();
    await readInBackground();
    expect(getLibrary().engineProblem).toEqual("download");
    expect(readIds()).toEqual("u");
  });

  test("reads the games when the player tries again", async () => {
    readAgain();

    expect(getLibrary().engineProblem).toBeNull();
    await isDone(unread);
  });

  test("reads every game when the player tries again, also one that was still waiting for an answer", async () => {
    const [stuck, failing] = [game("s", 3), game("f", 2)];
    stopReading();
    updateLibrary({ engineProblem: null });
    readingCapacity.mockReturnValue({ workers: 2, games: 2 });
    openWith(stuck, failing);
    analyseGame
      .mockReturnValueOnce(new Promise(() => {}))
      .mockRejectedValueOnce(new DownloadError("The worker didn't arrive"));
    await readInBackground();
    await vi.waitFor(() => expect(getLibrary()).toMatchObject({ engineProblem: "download", beingRead: new Set() }));

    readAgain();

    await isDone(stuck, failing);
  });

  test("reads them by itself once another page has it", async () => {
    download.set({ share: 0.5, isReady: false });
    expect(getLibrary().engineProblem).toEqual("download");

    download.set({ share: null, isReady: true });

    expect(getLibrary().engineProblem).toBeNull();
    await isDone(unread);
  });
});

test("reads a game that arrives while another is being read, without waiting for it", async () => {
  readingCapacity.mockReturnValue({ workers: 2, games: 2 });
  const [first, late] = [game("f", 1), game("l", 2)];
  const story = Promise.withResolvers();
  analyseGame.mockImplementationOnce((...asked) => story.promise.then(() => tellStory(...asked)));
  openWith(first);
  const reading = readInBackground();
  await vi.waitFor(() => expect(readIds()).toEqual("f"));

  openWith(late, first);
  readInBackground();
  await isDone(late);

  expect(createBrowserEngine).toHaveBeenCalledTimes(1);
  expect(engine.stop).not.toHaveBeenCalled();
  story.resolve();
  await reading;
  await isDone(late, first);
  expect(engine.stop).toHaveBeenCalled();
});

test("reports how far each game is while Stockfish reads it", async () => {
  const known = game("k", 1);
  openWith(known);
  const story = Promise.withResolvers();
  analyseGame.mockImplementationOnce((game, engine, options) => {
    options.onUpdate({ phase: "reading", read: 10, total: 20 });
    return story.promise.then(() => tellStory(game, engine, options));
  });
  const reading = readInBackground();
  await vi.waitFor(() => expect(sharesRead.get()).toEqual(new Map([[keyOf(known), 0.1]])));

  story.resolve();
  await reading;

  expect(sharesRead.get()).toEqual(new Map());
});

test("counts what it has read until a second after the last game, then starts from nothing", async () => {
  vi.useFakeTimers();
  const [first, second, later] = [game("f", 3), game("s", 2), game("l", 4)];
  openWith(first, second);
  await readInBackground();
  expect(getLibrary().batch.read).toEqual(new Set([first, second].map(keyOf)));

  vi.advanceTimersByTime(900);
  openWith(later, first, second);
  await readInBackground();
  vi.advanceTimersByTime(900);
  expect(getLibrary().batch.read.size).toBe(3);

  vi.advanceTimersByTime(100);
  expect(getLibrary().batch.read.size).toBe(0);
  vi.useRealTimers();
});

test("keeps counting after it made way for a game that's open", async () => {
  vi.useFakeTimers();
  const [first, second] = [game("f", 2), game("s", 1)];
  openWith(first, second);
  analyseGame.mockImplementationOnce(tellStory).mockReturnValueOnce(new Promise(() => {}));
  const stopped = readInBackground();
  await vi.waitFor(() => expect(readIds()).toEqual("fs"));

  const release = holdReading();
  await stopped;
  vi.advanceTimersByTime(5000);

  expect(getLibrary().batch.read).toEqual(new Set([keyOf(first)]));
  startBatch();
  expect(getLibrary().batch.read.size).toBe(0);
  emptyLibrary();
  release();
  vi.useRealTimers();
});

test("counts a game that was read on its own page, unless it was the last one", async () => {
  const [first, second] = [game("f", 2), game("s", 1)];
  openWith(first, second);
  analyseGame.mockReturnValue(new Promise(() => {}));

  let release = holdReading();
  readAnalysis.mockResolvedValueOnce(storyOf(first));
  await recall(first);
  release();
  expect(getLibrary().batch.read).toEqual(new Set([keyOf(first)]));

  release = holdReading();
  readAnalysis.mockResolvedValueOnce(storyOf(second));
  await recall(second);
  release();
  expect(getLibrary().batch.read.size).toBe(0);
});

test("goes on from the answers that it had when it was stopped", async () => {
  const unread = game("u", 1);
  openWith(unread);
  engine.evaluate.mockResolvedValue({ cp: 20 });
  analyseGame.mockImplementationOnce(async (_, { evaluate }) => {
    await evaluate("fen", 10);
    return new Promise(() => {});
  });
  readInBackground();
  await vi.waitFor(() => expect(engine.evaluate).toHaveBeenCalled());

  stopReading();

  const answers = { "10 fen": { cp: 20 } };
  expect(saveAnswers).toHaveBeenCalledExactlyOnceWith(unread, answers);
  readAnswers.mockResolvedValueOnce(answers);
  await readInBackground();
  expect(analyseGame.mock.lastCall[1].answers).toEqual(answers);
  expect(engine.evaluate).toHaveBeenCalledTimes(1);
});

test("doesn't start a stopped engine once a saved story has been looked for", async () => {
  openWith(game("k", 1));
  const saved = Promise.withResolvers();
  readAnalysis.mockReturnValueOnce(saved.promise);
  const reading = readInBackground();
  await vi.waitFor(() => expect(readAnalysis).toHaveBeenCalled());

  stopReading();
  await reading;
  saved.resolve(undefined);
  await saved.promise;
  await new Promise((resolve) => setTimeout(resolve));

  expect(analyseGame).not.toHaveBeenCalled();
  expect(sharesRead.get().size).toBe(0);
});
