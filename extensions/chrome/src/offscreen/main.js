import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { readGame } from "@/postgame/read-game.js";

const STEPS = 20;
const KEEP_AWAKE_MS = 20_000;
const engines = new Map();

function reportProgress(tabId) {
  let reported = -1;
  let progress = { read: 0, total: 1 };
  const send = () => chrome.runtime.sendMessage({ action: "POSTGAME_PROGRESS", tabId, ...progress }).catch(() => {});
  const keepingAwake = setInterval(send, KEEP_AWAKE_MS);
  return {
    onUpdate({ phase, read = 0, total = 1 }) {
      const step = phase === "reading" ? Math.floor((read / total) * STEPS) : STEPS;
      if (step === reported) return;
      reported = step;
      progress = phase === "reading" ? { read, total } : { isExplaining: true };
      send();
    },
    stop: () => clearInterval(keepingAwake),
  };
}

async function findCard({ game: finished, language, tabId = null }) {
  const game = readGame(finished);
  const engine = createBrowserEngine();
  engines.set(tabId, engine);
  const { onUpdate, stop } = reportProgress(tabId);
  try {
    const analysis = await analyseGame(game, engine, { onlyTheStory: true, onUpdate });
    return chooseCard(game, analysis, language);
  } finally {
    stop();
    engine.stop();
    if (engines.get(tabId) === engine) engines.delete(tabId);
  }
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
