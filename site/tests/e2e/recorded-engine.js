import { readFileSync } from "node:fs";
import path from "node:path";
import { analyseGame } from "../../../insights/src/analysis.js";
import { recordedAnswers, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

const RECORDED_HEADER = "x-recorded";
const WORKER = readFileSync(path.join(import.meta.dirname, "recorded-engine-worker.js"), "utf8");

const toLine = ({ cp, mate, pv }) =>
  `info depth 1 score ${mate === null ? `cp ${cp}` : `mate ${mate}`} pv ${pv.join(" ")}`;
const RECORDED = new Map(recordedAnswers().map(({ nodes, fen, ...answer }) => [`${nodes} ${fen}`, answer]));
const ANSWERS = Object.fromEntries(Array.from(RECORDED, ([question, answer]) => [question, toLine(answer)]));

export async function replayEngine(target, answers = ANSWERS) {
  const body = `self.recordedAnswers = ${JSON.stringify(answers)};\n${WORKER}`;
  const headers = { "content-type": "text/javascript", [RECORDED_HEADER]: "yes" };
  await target.route("**/engine/*.js", (route) => route.fulfill({ headers, body }));
}

export const isRealEngine = (response) =>
  /\/engine\/[^/]+\.js$/.test(new URL(response.url()).pathname) && !response.headers()[RECORDED_HEADER];

export const keepStockfishFromStarting = (page) => page.route("**/engine/*.wasm?stockfish", () => {});

export async function answerOnlyTheStory(page, id) {
  const asked = {};
  async function evaluate(fen, nodes) {
    const question = `${nodes} ${fen}`;
    asked[question] = ANSWERS[question];
    return RECORDED.get(question);
  }
  await analyseGame(recordedGame(id), { evaluate }, { onlyTheStory: true });
  await keepStockfishFromStarting(page);
  await replayEngine(page, asked);
}
