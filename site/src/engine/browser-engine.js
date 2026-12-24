const ENGINE_URL = "/engine/stockfish-19-lite-single.js";
const START_TIMEOUT_MS = 120_000;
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
  createWorker = () => new Worker(ENGINE_URL),
  size = workersFor(navigator.hardwareConcurrency),
} = {}) {
  const lanes = Array.from({ length: size }, () => createLane(createWorker));
  return {
    evaluate(fen, nodes, onLooked) {
      const quietest = lanes.reduce((best, lane) => (lane.waiting() < best.waiting() ? lane : best));
      return quietest.evaluate(fen, nodes, onLooked);
    },
    stop: () => lanes.forEach((lane) => lane.stop()),
  };
}

function createLane(createWorker) {
  let worker = null;
  let queue = Promise.resolve();
  let waiting = 0;
  let generation = 0;

  const ask = (commands, answer, onLine = () => {}) =>
    new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        const line = String(data);
        onLine(line);
        if (line.startsWith(answer)) resolve();
      };
      worker.onerror = (event) => reject(new Error(event.message || "The engine couldn't start"));
      commands.forEach((command) => worker.postMessage(command));
    });

  async function search(fen, nodes, asked, onLooked) {
    if (asked !== generation) throw new Error("The engine was stopped");
    if (!worker) {
      worker = createWorker();
      await Promise.race([ask(["uci"], "uciok"), failAfter(START_TIMEOUT_MS)]);
    }
    let latest = { cp: 0, mate: null, pv: [] };
    await ask(["ucinewgame", `position fen ${fen}`, `go nodes ${nodes}`], "bestmove", (line) => {
      latest = parseScore(line) ?? latest;
      const looked = parseNodes(line);
      if (looked !== null) onLooked(looked);
    });
    return latest;
  }

  return {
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
    stop() {
      generation++;
      worker?.terminate();
      worker = null;
      queue = Promise.resolve();
      waiting = 0;
    },
  };
}

const failAfter = (ms) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error("The engine took too long to start")), ms));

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
