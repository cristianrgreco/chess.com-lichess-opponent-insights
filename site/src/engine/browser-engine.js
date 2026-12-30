import { CannotRunError, DownloadError } from "./download.js";
import { downloadStockfish } from "./stockfish-files.js";

const START_TIMEOUT_MS = 120_000;
const DID_NOT_ARRIVE = /NetworkError|Load failed|Blob loading failed/;
const CANNOT_RUN = /WebAssembly|out of memory|could not allocate/i;
const FEWEST_WORKERS = 2;
const MOST_WORKERS = 4;

const FREE_PROCESSORS = 2;
const MOST_READING_WORKERS = 6;
const LITTLE_MEMORY_GB = 4;
const WORKERS_WITH_LITTLE_MEMORY = 2;
const MOST_GAMES_AT_ONCE = 3;

const workersFor = (processors = 2) =>
  processors === 1 ? 1 : Math.max(FEWEST_WORKERS, Math.min(MOST_WORKERS, Math.floor(processors / 2)));

export function readingCapacity({ hardwareConcurrency = 2, deviceMemory } = navigator) {
  const memoryLimit = deviceMemory <= LITTLE_MEMORY_GB ? WORKERS_WITH_LITTLE_MEMORY : MOST_READING_WORKERS;
  const workers = Math.max(1, Math.min(MOST_READING_WORKERS, memoryLimit, hardwareConcurrency - FREE_PROCESSORS));
  return { workers, games: Math.min(MOST_GAMES_AT_ONCE, workers) };
}

export function createBrowserEngine({
  createWorker = () => new Worker(new URL("./stockfish-worker.js", import.meta.url)),
  download = downloadStockfish,
  size = workersFor(navigator.hardwareConcurrency),
} = {}) {
  const lanes = Array.from({ length: size }, () => createLane({ createWorker, download }));
  return {
    evaluate(fen, nodes, onLooked) {
      const quietest = lanes.reduce((best, lane) => (lane.waiting() < best.waiting() ? lane : best));
      return quietest.evaluate(fen, nodes, onLooked);
    },
    rank(fen, nodes, count) {
      const quietest = lanes.reduce((best, lane) => (lane.waiting() < best.waiting() ? lane : best));
      return quietest.rank(fen, nodes, count);
    },
    stop: () => lanes.forEach((lane) => lane.stop()),
  };
}

function createLane({ createWorker, download }) {
  let worker = null;
  let queue = Promise.resolve();
  let waiting = 0;
  let generation = 0;

  const failWith = (reject) => {
    worker.onerror = (event) => {
      event.preventDefault();
      reject(explainFailure(event));
    };
  };

  const ask = (commands, answer, onLine = () => {}) =>
    new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        const line = String(data);
        onLine(line);
        if (line.startsWith(answer)) resolve();
      };
      failWith(reject);
      commands.forEach((command) => worker.postMessage(command));
    });

  function stop() {
    generation++;
    worker?.terminate();
    worker = null;
    queue = Promise.resolve();
    waiting = 0;
  }

  function checkIsWanted(asked) {
    if (asked !== generation) throw new DOMException("The engine was stopped", "AbortError");
  }

  async function setUp(asked) {
    worker = createWorker();
    const wasm = await new Promise((resolve, reject) => {
      failWith(reject);
      download().then(resolve, reject);
    });
    checkIsWanted(asked);
    worker.postMessage(wasm);
    await Promise.race([ask(["uci"], "uciok"), failAfter(START_TIMEOUT_MS)]).finally(() => checkIsWanted(asked));
  }

  async function stopIfItFails(asked, step) {
    try {
      await step();
    } catch (err) {
      if (asked === generation) stop();
      throw err;
    }
  }

  async function search(fen, nodes, asked, onLooked) {
    checkIsWanted(asked);
    if (!worker) await stopIfItFails(asked, () => setUp(asked));
    let latest = { cp: 0, mate: null, pv: [] };
    const readLine = (line) => {
      latest = parseScore(line) ?? latest;
      const looked = parseNodes(line);
      if (looked !== null) onLooked(looked);
    };
    await stopIfItFails(asked, () =>
      ask(["ucinewgame", `position fen ${fen}`, `go nodes ${nodes}`], "bestmove", readLine),
    );
    return latest;
  }

  async function searchSeveral(fen, nodes, count, asked) {
    checkIsWanted(asked);
    if (!worker) await stopIfItFails(asked, () => setUp(asked));
    const found = [];
    const readLine = (line) => {
      const [, place] = line.match(/ multipv (\d+)/) ?? [];
      const score = place && parseScore(line);
      if (score) found[place - 1] = score;
    };
    const several = (value) => `setoption name MultiPV value ${value}`;
    await stopIfItFails(asked, () =>
      ask(["ucinewgame", several(count), `position fen ${fen}`, `go nodes ${nodes}`], "bestmove", readLine),
    );
    worker.postMessage(several(1));
    return found.filter(Boolean);
  }

  return {
    stop,
    rank(fen, nodes, count) {
      waiting++;
      const asked = generation;
      const answer = queue
        .then(() => searchSeveral(fen, nodes, count, asked))
        .finally(() => {
          if (asked === generation) waiting--;
        });
      queue = answer.catch(() => {});
      return answer;
    },
    waiting: () => waiting,
    evaluate(fen, nodes, onLooked = () => {}) {
      waiting++;
      const asked = generation;
      const answer = queue
        .then(() => search(fen, nodes, asked, onLooked))
        .finally(() => {
          if (asked === generation) waiting--;
        });
      queue = answer.catch(() => {});
      return answer;
    },
  };
}

function explainFailure({ message }) {
  if (message === undefined) return new DownloadError("The worker didn't arrive");
  if (DID_NOT_ARRIVE.test(message)) return new DownloadError(message);
  return CANNOT_RUN.test(message) ? new CannotRunError(message) : new Error(message);
}

const failAfter = (ms) =>
  new Promise((_, reject) => setTimeout(() => reject(new CannotRunError("The engine took too long to start")), ms));

function parseNodes(line) {
  const [, nodes] = line.match(/^info .*\bnodes (\d+)/) ?? [];
  return nodes ? Number(nodes) : null;
}

export function parseScore(line) {
  const [, unit, value] = line.match(/ score (cp|mate) (-?\d+)/) ?? [];
  const [, pv] = line.match(/ pv (.+)$/) ?? [];
  if (!unit || !pv || line.includes("bound")) return null;
  return {
    cp: unit === "cp" ? Number(value) : null,
    mate: unit === "mate" ? Number(value) : null,
    pv: pv.trim().split(" "),
  };
}
