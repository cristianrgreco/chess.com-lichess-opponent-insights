const answers = fetch("/engine/recorded-answers.json").then((response) => response.json());
let position = null;
let stockfish = null;

function startStockfish() {
  const worker = new Worker(`${self.location.pathname}?stockfish`);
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

async function search(command) {
  const nodes = command.replace("go nodes ", "");
  const fen = position.replace("position fen ", "");
  const answer = (await answers)[`${nodes} ${fen}`];
  if (!answer) return askStockfish(command);
  self.postMessage(answer);
  self.postMessage("bestmove");
}

self.onmessage = ({ data }) => {
  if (data === "uci") self.postMessage("uciok");
  if (data.startsWith("position fen ")) position = data;
  if (data.startsWith("go nodes ")) search(data);
};
