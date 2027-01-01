import { levelToAsk } from "@insights/at-your-level.js";
import PeopleWorker from "./people-worker.js?worker";
import { DownloadError } from "@/engine/download.js";
import { countUse, reportError } from "@/usage/usage.js";

const LONGEST_WAIT_MS = 1000;

const addressOf = (level) => `/people/maia-${level}.pb`;

let worker = null;
let asked = 0;
const waiting = new Map();

function settle(id, settleWith) {
  const question = waiting.get(id);
  waiting.delete(id);
  if (question) settleWith(question);
}

function giveUp(message) {
  worker?.terminate();
  worker = null;
  [...waiting.keys()].forEach((id) => settle(id, ({ reject }) => reject(new DownloadError(message))));
}

function openWorker() {
  worker = new PeopleWorker();
  worker.addEventListener("message", ({ data: { id, guesses, problem, isDownload } }) =>
    settle(id, ({ resolve, reject }) => {
      if (problem) reject(isDownload ? new DownloadError(problem) : new Error(problem));
      else resolve(guesses);
    }),
  );
  worker.addEventListener("error", (event) => {
    event.preventDefault();
    giveUp(event.message ?? "The worker didn't arrive");
  });
}

function ask(address, positions) {
  if (!worker) openWorker();
  const id = ++asked;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, address, positions });
  });
}

const giveUpWaiting = () => new Promise((resolve) => setTimeout(() => resolve(false), LONGEST_WAIT_MS));

export function askPeople(game) {
  const level = levelToAsk(game);
  if (level === null) return null;
  let hasFailed = false;
  let arriving = null;
  let isCounted = false;
  async function askUnlessFailed(positions) {
    if (hasFailed) return null;
    try {
      return await ask(addressOf(level), positions);
    } catch (err) {
      if (hasFailed) return null;
      hasFailed = true;
      console.error("Couldn't compare with players at this level", err);
      reportError(err);
      return null;
    }
  }
  const prepare = () => (arriving ??= askUnlessFailed(null).then(() => !hasFailed));
  return {
    prepare,
    async guessMoves(positions) {
      const hasArrived = await Promise.race([prepare(), giveUpWaiting()]);
      if (!isCounted) countUse(hasArrived ? "findLevel" : "missLevel");
      isCounted = true;
      return hasArrived ? askUnlessFailed(positions) : null;
    },
  };
}
