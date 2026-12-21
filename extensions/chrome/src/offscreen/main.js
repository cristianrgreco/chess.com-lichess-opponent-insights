import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { readGame } from "@/postgame/read-game.js";

const STEPS = 20;

function reportProgress(tabId) {
  let reported = -1;
  return ({ phase, read = 0, total = 1 }) => {
    const step = phase === "reading" ? Math.floor((read / total) * STEPS) : STEPS;
    if (step === reported) return;
    reported = step;
    const progress = phase === "reading" ? { read, total } : { isExplaining: true };
    chrome.runtime.sendMessage({ action: "POSTGAME_PROGRESS", tabId, ...progress }).catch(() => {});
  };
}

async function findCard({ game: finished, language, tabId = null }) {
  const game = readGame(finished);
  const engine = createBrowserEngine();
  try {
    const analysis = await analyseGame(game, engine, { onlyTheStory: true, onUpdate: reportProgress(tabId) });
    return chooseCard(game, analysis, language);
  } finally {
    engine.stop();
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== "ANALYSE_FINISHED_GAME") return undefined;
  findCard(message.payload).then(sendResponse, (err) => {
    console.error("Couldn't analyse the finished game", err);
    sendResponse(null);
  });
  return true;
});
