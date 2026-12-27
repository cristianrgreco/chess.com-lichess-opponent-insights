import path from "node:path";
import { analyseGame } from "../../../insights/src/analysis.js";
import { recordedAnswers, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

const WORKER = path.resolve(import.meta.dirname, "recorded-engine-worker.js");

const toLine = ({ cp, mate, pv }) =>
  `info depth 1 score ${mate === null ? `cp ${cp}` : `mate ${mate}`} pv ${pv.join(" ")}`;
const RECORDED = new Map(recordedAnswers().map(({ nodes, fen, ...answer }) => [`${nodes} ${fen}`, answer]));
const ANSWERS = Object.fromEntries(Array.from(RECORDED, ([question, answer]) => [question, toLine(answer)]));

export async function replayEngine(context) {
  await context.route("**/engine/recorded-answers.json", (route) => route.fulfill({ json: ANSWERS }));
  await context.route("**/engine/*.js", (route) => route.fulfill({ path: WORKER }));
}

export const keepStockfishFromStarting = (page) => page.route("**/engine/*.wasm", () => {});

export async function answerOnlyTheStory(page, id) {
  const asked = {};
  async function evaluate(fen, nodes) {
    const question = `${nodes} ${fen}`;
    asked[question] = ANSWERS[question];
    return RECORDED.get(question);
  }
  await analyseGame(recordedGame(id), { evaluate }, { onlyTheStory: true });
  await keepStockfishFromStarting(page);
  await page.route("**/engine/recorded-answers.json", (route) => route.fulfill({ json: asked }));
}
