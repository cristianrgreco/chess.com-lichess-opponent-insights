import { analyseGame } from "@insights/analysis.js";
import { BAR_FILLS_MS } from "@insights/progress.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { followAnalysis } from "@/offscreen/follow-analysis.js";
import { readGame } from "@/postgame/read-game.js";

const engines = new Map();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const reportProgress = (tabId) =>
  followAnalysis((progress) => {
    chrome.runtime.sendMessage({ action: "POSTGAME_PROGRESS", tabId, ...progress }).catch(() => {});
  });

async function analyse(game, tabId) {
  const engine = createBrowserEngine();
  engines.set(tabId, engine);
  try {
    return await analyseGame(game, engine, { onlyTheStory: true, onUpdate: reportProgress(tabId) });
  } finally {
    engine.stop();
    if (engines.get(tabId) === engine) engines.delete(tabId);
  }
}

async function findCard({ game: finished, language, tabId = null }) {
  const game = readGame(finished);
  const card = chooseCard(game, await analyse(game, tabId), language);
  await wait(BAR_FILLS_MS);
  return card;
}

function stopEngineOf(tabId) {
  engines.get(tabId)?.stop();
  engines.delete(tabId);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "STOP_POSTGAME_ANALYSIS") stopEngineOf(sender.tab?.id);
  if (message.action !== "ANALYSE_FINISHED_GAME") return undefined;
  findCard(message.payload).then(sendResponse, (err) => {
    console.error("Couldn't analyse the finished game", err);
    sendResponse(null);
  });
  return true;
});
