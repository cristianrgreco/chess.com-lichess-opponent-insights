const STOCKFISH = "/engine/stockfish-19-lite-single";

let position = null;
let stockfish = null;

function startStockfish() {
  const worker = new Worker(`${STOCKFISH}.js?stockfish#${STOCKFISH}.wasm?stockfish`);
  return new Promise((resolve) => {
    worker.onmessage = ({ data }) => String(data).startsWith("uciok") && resolve(worker);
    worker.postMessage("uci");
  });
}

async function askStockfish(command) {
  stockfish ??= startStockfish();
  const worker = await stockfish;
  worker.onmessage = ({ data }) => self.postMessage(data);
  for (const line of ["ucinewgame", position, command]) worker.postMessage(line);
}

function search(command) {
  const nodes = command.replace("go nodes ", "");
  const fen = position.replace("position fen ", "");
  const answer = self.recordedAnswers[`${nodes} ${fen}`];
  if (!answer) return askStockfish(command);
  self.postMessage(answer);
  self.postMessage("bestmove");
}

self.onmessage = ({ data }) => {
  if (data === "uci") self.postMessage("uciok");
  if (data.startsWith("position fen ")) position = data;
  if (data.startsWith("go nodes ")) search(data);
};
