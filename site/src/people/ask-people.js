import { levelToAsk } from "@insights/at-your-level.js";
import { DownloadError } from "@/engine/download.js";
import { reportError } from "@/usage/usage.js";

const LONGEST_WAIT_MS = 60_000;

const addressOf = (level) => `/people/maia-${level}.pb.gz`;
const createPeopleWorker = () => new Worker(new URL("./people-worker.js", import.meta.url), { type: "module" });

let worker = null;
let asked = 0;
const waiting = new Map();

function settle(id, settleWith) {
  const question = waiting.get(id);
  if (!question) return;
  waiting.delete(id);
  clearTimeout(question.timer);
  settleWith(question);
}

function giveUp(message) {
  worker?.terminate();
  worker = null;
  [...waiting.keys()].forEach((id) => settle(id, ({ reject }) => reject(new DownloadError(message))));
}

function openWorker() {
  worker = createPeopleWorker();
  worker.addEventListener("message", ({ data: { id, guesses, problem, isDownload } }) =>
    settle(id, ({ resolve, reject }) => {
      if (guesses) resolve(guesses);
      else reject(isDownload ? new DownloadError(problem) : new Error(problem));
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
    const timer = setTimeout(() => giveUp("The guesses took too long"), LONGEST_WAIT_MS);
    waiting.set(id, { resolve, reject, timer });
    worker.postMessage({ id, address, positions });
  });
}

export function askPeople(game) {
  const level = levelToAsk(game);
  if (level === null) return null;
  return async (positions) => {
    try {
      return await ask(addressOf(level), positions);
    } catch (err) {
      console.error("Couldn't compare with players at this level", err);
      reportError(err);
      return null;
    }
  };
}
