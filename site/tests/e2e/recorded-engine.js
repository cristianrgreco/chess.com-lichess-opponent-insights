import path from "node:path";
import { recordedAnswers } from "../../../insights/tests/support/recorded-analysis.js";

const WORKER = path.resolve(import.meta.dirname, "recorded-engine-worker.js");

const toLine = ({ cp, mate, pv }) =>
  `info depth 1 score ${mate === null ? `cp ${cp}` : `mate ${mate}`} pv ${pv.join(" ")}`;
const ANSWERS = Object.fromEntries(
  recordedAnswers().map(({ nodes, fen, ...answer }) => [`${nodes} ${fen}`, toLine(answer)]),
);

export async function replayEngine(context) {
  await context.route("**/engine/recorded-answers.json", (route) => route.fulfill({ json: ANSWERS }));
  await context.route("**/engine/*.js", (route) => route.fulfill({ path: WORKER }));
}

export const keepStockfishFromStarting = (page) => page.route("**/engine/*.wasm", () => {});
