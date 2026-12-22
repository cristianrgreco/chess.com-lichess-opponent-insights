import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { holdReading, readInBackground, stopReading } from "@/library/background-reading.js";
import { emptyLibrary, getLibrary, updateLibrary } from "@/library/store.js";
import { keyOf, readStory, saveAnswers, saveStory } from "@/storage/saved.js";

vi.mock("@insights/analysis.js", () => ({ analyseGame: vi.fn() }));
vi.mock("@/engine/browser-engine.js", () => ({
  createBrowserEngine: vi.fn(),
  readingCapacity: () => ({ workers: 2, games: 1 }),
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
  await vi.waitFor(() => expect(getLibrary().beingRead).toEqual(new Set([keyOf(first)])));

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
