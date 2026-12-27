import { readFileSync } from "node:fs";
import path from "node:path";
import { recordedAnswers } from "../../../insights/tests/support/recorded-analysis.js";

const WORKER = readFileSync(path.join(import.meta.dirname, "recorded-engine-worker.js"), "utf8");

const toLine = ({ cp, mate, pv }) =>
  `info depth 1 score ${mate === null ? `cp ${cp}` : `mate ${mate}`} pv ${pv.join(" ")}`;
const ANSWERS = Object.fromEntries(
  recordedAnswers().map(({ nodes, fen, ...answer }) => [`${nodes} ${fen}`, toLine(answer)]),
);

export async function replayEngine(context) {
  const body = `self.recordedAnswers = ${JSON.stringify(ANSWERS)};\n${WORKER}`;
  await context.route("**/engine/*.js", (route) => route.fulfill({ contentType: "text/javascript", body }));
}

export const keepStockfishFromStarting = (page) => page.route("**/engine/*.wasm?stockfish", () => {});
