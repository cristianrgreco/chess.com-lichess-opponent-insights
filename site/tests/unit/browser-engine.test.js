import { CannotRunError, engineProblemOf } from "@/engine/download.js";
import { createBrowserEngine, parseScore, readingCapacity } from "@/engine/browser-engine.js";

class FakeWorker {
  static all = [];
  commands = [];
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(command) {
    this.commands.push(command);
    if (command === "uci") this.say("uciok");
  }
  say(line) {
    queueMicrotask(() => this.onmessage({ data: line }));
  }
  fail(message) {
    queueMicrotask(() => this.onerror(new ErrorEvent("error", { message })));
  }
  finish(cp) {
    this.say(`info depth 9 score cp ${cp} nodes 10 pv e2e4 e7e5`);
    this.say("bestmove e2e4");
  }
  terminate() {
    this.isStopped = true;
  }
}

const STOCKFISH = new Blob();
const download = vi.fn();

const settle = () => new Promise((resolve) => setTimeout(resolve));
const start = (size) => createBrowserEngine({ size, download, createWorker: () => new FakeWorker() });

beforeEach(() => {
  FakeWorker.all = [];
  download.mockResolvedValue(STOCKFISH);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("asks one worker for one position at a time", async () => {
  const engine = start(1);
  const first = engine.evaluate("first", 10);
  const second = engine.evaluate("second", 10);
  await settle();
  const [worker] = FakeWorker.all;
  expect(worker.commands).toEqual([STOCKFISH, "uci", "ucinewgame", "position fen first", "go nodes 10"]);

  worker.finish(40);
  expect(await first).toEqual({ cp: 40, mate: null, pv: ["e2e4", "e7e5"] });
  await settle();
  expect(worker.commands.at(-2)).toEqual("position fen second");
  worker.finish(-10);
  expect((await second).cp).toEqual(-10);
});

test("says how many positions it has looked at while it searches", async () => {
  const engine = start(1);
  const looked = [];
  const answer = engine.evaluate("first", 1000, (nodes) => looked.push(nodes));
  await settle();
  const [worker] = FakeWorker.all;

  worker.say("info depth 5 score cp 10 nodes 300 nps 9000 pv e2e4");
  worker.say("info string nodes are counted");
  worker.finish(40);
  await answer;

  expect(looked).toEqual([300, 10]);
});

test("shares positions between workers", async () => {
  const engine = start(2);
  engine.evaluate("first", 10);
  engine.evaluate("second", 10);
  await settle();

  expect(FakeWorker.all.map(({ commands }) => commands.at(-2))).toEqual(["position fen first", "position fen second"]);
});

test("stops its workers, and can start again", async () => {
  const engine = start(1);
  engine.evaluate("first", 10);
  await settle();

  engine.stop();
  engine.evaluate("second", 10);
  await settle();

  expect(FakeWorker.all.map(({ isStopped = false }) => isStopped)).toEqual([true, false]);
});

test("fails when a worker can't start, even while the files are on their way", async () => {
  const file = Promise.withResolvers();
  download.mockReturnValue(file.promise);
  const engine = start(2);
  const answers = [engine.evaluate("first", 10), engine.evaluate("second", 10)];
  await settle();
  const [early, late] = FakeWorker.all;
  late.postMessage = () => late.fail("out of memory");

  early.fail("blocked");
  await expect(answers[0]).rejects.toThrow("blocked");
  file.resolve(STOCKFISH);
  await expect(answers[1]).rejects.toThrow("out of memory");
});

test("fails at once when Stockfish can't be downloaded, and downloads it when asked again", async () => {
  download.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const engine = start(1);
  const first = engine.evaluate("first", 10);
  const queued = engine.evaluate("queued", 10);
  await expect(first).rejects.toThrow("Failed to fetch");
  await expect(queued).rejects.toThrow("Failed to fetch");
  expect(download).toHaveBeenCalledTimes(1);

  engine.evaluate("second", 10);
  await settle();

  const [failed, worker] = FakeWorker.all;
  expect(failed).toMatchObject({ isStopped: true, commands: [] });
  expect(worker.commands).toContain("position fen second");
});

test("says that a question was stopped, and not that a download failed before it", async () => {
  download.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const engine = start(1);
  await expect(engine.evaluate("first", 10)).rejects.toThrow("Failed to fetch");
  engine.evaluate("second", 10).catch(() => {});
  const third = engine.evaluate("third", 10);
  await settle();

  engine.stop();
  FakeWorker.all.at(-1).finish(0);

  await expect(third).rejects.toThrow("stopped");
});

test("tells a worker whose file didn't arrive from one that can't run", async () => {
  const engine = start(1);
  const failWith = async (options) => {
    const failure = engine.evaluate("first", 10).catch((err) => err);
    await settle();
    const event = options
      ? new ErrorEvent("error", { cancelable: true, ...options })
      : new Event("error", { cancelable: true });
    FakeWorker.all.at(-1).onerror(event);
    expect(event.defaultPrevented).toBe(true);
    const err = await failure;
    return [err.name, engineProblemOf(err)];
  };

  expect(await failWith()).toEqual(["DownloadError", "download"]);
  for (const message of [
    "Uncaught NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope'",
    "NetworkError: Load failed",
    "TypeError: Blob loading failed",
  ]) {
    expect(await failWith({ message })).toEqual(["DownloadError", "download"]);
  }
  for (const message of ["ReferenceError: WebAssembly is not defined", "RangeError: Out of memory"]) {
    expect(await failWith({ message })).toEqual(["CannotRunError", "engine"]);
  }
  expect(await failWith({ message: "RuntimeError: unreachable" })).toEqual(["Error", "engine"]);
});

test("gives a slow download its time, and the engine two minutes to start after it", async () => {
  vi.useFakeTimers();
  const file = Promise.withResolvers();
  download.mockReturnValue(file.promise);
  vi.spyOn(FakeWorker.prototype, "postMessage").mockReturnValue();
  const settled = vi.fn();
  start(1).evaluate("first", 10).catch(settled);
  await vi.advanceTimersByTimeAsync(200_000);
  expect(settled).not.toHaveBeenCalled();

  file.resolve(STOCKFISH);
  await vi.advanceTimersByTimeAsync(119_000);
  expect(settled).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);

  expect(settled).toHaveBeenCalledWith(new CannotRunError("The engine took too long to start"));
});

test("doesn't blame an engine that was stopped while it started for taking too long", async () => {
  vi.useFakeTimers();
  vi.spyOn(FakeWorker.prototype, "postMessage").mockReturnValue();
  const engine = start(1);
  const settled = vi.fn();
  engine.evaluate("first", 10).catch(settled);
  await vi.advanceTimersByTimeAsync(1000);

  engine.stop();
  await vi.advanceTimersByTimeAsync(120_000);

  expect(settled).toHaveBeenCalledWith(expect.objectContaining({ name: "AbortError" }));
});

test("starts nothing when it's stopped before the files arrive", async () => {
  const file = Promise.withResolvers();
  download.mockReturnValue(file.promise);
  const engine = start(1);
  const answer = engine.evaluate("first", 10);
  await settle();

  engine.stop();
  file.resolve(STOCKFISH);

  await expect(answer).rejects.toThrow("stopped");
  expect(FakeWorker.all).toMatchObject([{ isStopped: true, commands: [] }]);
});

test.each([
  ["info depth 3 score mate -2 nodes 9 pv a2a3 b7b5", { cp: null, mate: -2, pv: ["a2a3", "b7b5"] }],
  ["info depth 3 score cp 12 lowerbound nodes 9 pv a2a3", null],
  ["info depth 3 currmove a2a3", null],
])("reads %s", (line, expected) => {
  expect(parseScore(line)).toEqual(expected);
});

test("starts nothing new after it's stopped", async () => {
  const engine = start(1);
  engine.evaluate("first", 10).catch(() => {});
  const second = engine.evaluate("second", 10);
  await settle();

  engine.stop();
  FakeWorker.all[0].finish(0);
  await settle();

  await expect(second).rejects.toThrow("stopped");
  expect(FakeWorker.all).toHaveLength(1);
});

test.each([
  [1, 1],
  [2, 2],
  [3, 2],
  [4, 2],
  [6, 3],
  [16, 4],
])("on %i processors, reads a game with %i workers", async (processors, workers) => {
  vi.spyOn(navigator, "hardwareConcurrency", "get").mockReturnValue(processors);
  const engine = start();
  Array.from({ length: 10 }, (_, i) => engine.evaluate(`position ${i}`, 10));
  await settle();

  expect(FakeWorker.all).toHaveLength(workers);
});

test.each([
  [{ hardwareConcurrency: 2 }, { workers: 1, games: 1 }],
  [{ hardwareConcurrency: 4 }, { workers: 2, games: 2 }],
  [
    { hardwareConcurrency: 8, deviceMemory: 4 },
    { workers: 2, games: 2 },
  ],
  [
    { hardwareConcurrency: 8, deviceMemory: 8 },
    { workers: 6, games: 3 },
  ],
  [{ hardwareConcurrency: 16 }, { workers: 6, games: 3 }],
])("reads in the background with room to spare on %o", (device, capacity) => {
  expect(readingCapacity(device)).toEqual(capacity);
});

test("starts a new worker after one breaks in the middle of a search", async () => {
  const engine = start(1);
  const first = engine.evaluate("first", 10);
  await settle();
  FakeWorker.all[0].fail("unreachable");
  await expect(first).rejects.toThrow("unreachable");

  const again = engine.evaluate("first", 10);
  await settle();
  FakeWorker.all[1].finish(40);

  expect(FakeWorker.all[0].isStopped).toBe(true);
  expect((await again).cp).toEqual(40);
});
