import "@/polyfills.js";
import { analyseGame } from "@insights/analysis.js";
import { BAR_FILLS_MS } from "@insights/progress.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { followAnalysis } from "@/offscreen/follow-analysis.js";
import { readGame } from "@/postgame/read-game.js";

const engines = new Map();

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const reportProgress = (page) =>
  followAnalysis((progress) => {
    chrome.runtime.sendMessage({ action: "POSTGAME_PROGRESS", page, ...progress }).catch(() => {});
  });

async function analyse(game, page) {
  const engine = createBrowserEngine();
  engines.set(page.documentId, engine);
  try {
    return await analyseGame(game, engine, { onlyTheStory: true, onUpdate: reportProgress(page) });
  } finally {
    engine.stop();
    if (engines.get(page.documentId) === engine) engines.delete(page.documentId);
  }
}

async function findCard({ game: finished, language, page }) {
  const game = readGame(finished);
  const card = chooseCard(game, await analyse(game, page), language);
  await wait(BAR_FILLS_MS);
  return card;
}

function stopEngineOf(documentId) {
  engines.get(documentId)?.stop();
  engines.delete(documentId);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "STOP_POSTGAME_ANALYSIS") stopEngineOf(sender.documentId);
  if (message.action !== "ANALYSE_FINISHED_GAME") return undefined;
  findCard(message.payload).then(sendResponse, (err) => {
    console.error("Couldn't analyse the finished game", err);
    sendResponse(null);
  });
  return true;
});
