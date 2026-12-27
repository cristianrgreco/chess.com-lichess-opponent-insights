import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine, readingCapacity } from "@/engine/browser-engine.js";
import { holdReading, readInBackground, startBatch, stopReading } from "@/library/background-reading.js";
import { emptyLibrary, getLibrary, sharesRead, updateLibrary } from "@/library/store.js";
import { keyOf, readStory, saveAnswers, saveStory } from "@/storage/saved.js";

vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));
vi.mock("@/engine/browser-engine.js", () => ({
  createBrowserEngine: vi.fn(),
  readingCapacity: vi.fn(),
}));
vi.mock("@/storage/saved.js", async (original) => ({
  ...(await original()),
  readStory: vi.fn(async () => undefined),
  readAnalysis: vi.fn(async () => undefined),
  saveStory: vi.fn(async () => {}),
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
const storyOf = ({ id }) => ({ story: { kind: id } });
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
  analyseGame.mockImplementation(async (read) => storyOf(read));
});

test("reads lost games first, then the newest, and saves each story", async () => {
  const [won, old, lost, short] = [game("w", 9, "won"), game("o", 1), game("l", 5), game("s", 8, "lost", 9)];
  openWith(won, short, lost, old);

  await readInBackground();

  expect(readIds()).toEqual("low");
  expect(getLibrary().stories.get(keyOf(lost))).toEqual(storyOf(lost));
  expect(saveStory.mock.calls.map(([{ id }]) => id).join("")).toEqual("low");
  expect(saveAnswers).toHaveBeenCalledTimes(3);
  expect(getLibrary().beingRead.size).toBe(0);
  expect(engine.stop).toHaveBeenCalled();
});

test("doesn't ask the engine about a game that was read before", async () => {
  const known = game("k", 1);
  openWith(known);
  readStory.mockResolvedValueOnce(storyOf(known));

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
  expect(getLibrary()).toMatchObject({ hasFailed: false, beingRead: new Set() });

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
  analyseGame.mockRejectedValue(new Error("The engine couldn't start"));

  await readInBackground();
  await readInBackground();

  expect(getLibrary()).toMatchObject({ hasFailed: true, beingRead: new Set() });
  expect(readIds()).toEqual("f");
});

test("reads a game that arrives while another is being read, without waiting for it", async () => {
  readingCapacity.mockReturnValue({ workers: 2, games: 2 });
  const [first, late] = [game("f", 1), game("l", 2)];
  const story = Promise.withResolvers();
  analyseGame.mockReturnValueOnce(story.promise);
  openWith(first);
  const reading = readInBackground();
  await vi.waitFor(() => expect(readIds()).toEqual("f"));

  openWith(late, first);
  readInBackground();
  await isDone(late);

  expect(createBrowserEngine).toHaveBeenCalledTimes(1);
  expect(engine.stop).not.toHaveBeenCalled();
  story.resolve(storyOf(first));
  await reading;
  await isDone(late, first);
  expect(engine.stop).toHaveBeenCalled();
});

test("reports how far each game is while Stockfish reads it", async () => {
  const known = game("k", 1);
  openWith(known);
  const story = Promise.withResolvers();
  analyseGame.mockImplementationOnce((_, __, { onUpdate }) => {
    onUpdate({ phase: "reading", read: 10, total: 20 });
    return story.promise;
  });
  const reading = readInBackground();
  await vi.waitFor(() => expect(sharesRead.get()).toEqual(new Map([[keyOf(known), 0.1]])));

  story.resolve(storyOf(known));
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
  analyseGame.mockResolvedValueOnce(storyOf(first)).mockReturnValueOnce(new Promise(() => {}));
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

test("ends when it's stopped while its last story is being saved", async () => {
  const known = game("k", 1);
  openWith(known);
  const saved = Promise.withResolvers();
  saveStory.mockReturnValueOnce(saved.promise);
  const reading = readInBackground();
  await vi.waitFor(() => expect(saveStory).toHaveBeenCalled());

  stopReading();
  saved.resolve();
  await reading;
  await isDone(known);

  expect(engine.stop).toHaveBeenCalledTimes(1);
});

test("doesn't start a stopped engine once a saved story has been looked for", async () => {
  openWith(game("k", 1));
  const saved = Promise.withResolvers();
  readStory.mockReturnValueOnce(saved.promise);
  const reading = readInBackground();
  await vi.waitFor(() => expect(readStory).toHaveBeenCalled());

  stopReading();
  await reading;
  saved.resolve(undefined);
  await saved.promise;
  await new Promise((resolve) => setTimeout(resolve));

  expect(analyseGame).not.toHaveBeenCalled();
  expect(sharesRead.get().size).toBe(0);
});
