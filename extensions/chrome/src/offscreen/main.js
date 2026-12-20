import { analyseGame } from "@insights/analysis.js";
import { createBrowserEngine } from "@site/engine/browser-engine.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { readGame } from "@/postgame/read-game.js";

async function findCard({ game: finished, language }) {
  const game = readGame(finished);
  const engine = createBrowserEngine();
  try {
    return chooseCard(game, await analyseGame(game, engine), language);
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
