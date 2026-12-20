import { createHookCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";

const ANALYSIS_PAGE = "src/offscreen/index.html";
const LONGEST_ANALYSIS_MS = 30_000;
const SHORTEST_GAME = 10;

let analyses = 0;

const giveUpAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve(null), ms));

async function openAnalysisPage() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: ANALYSIS_PAGE,
    reasons: ["WORKERS"],
    justification: "Analyses a game once it has finished",
  });
}

async function analyse(payload) {
  analyses++;
  try {
    await openAnalysisPage();
    return await Promise.race([
      chrome.runtime.sendMessage({ action: "ANALYSE_FINISHED_GAME", payload }),
      giveUpAfter(LONGEST_ANALYSIS_MS),
    ]);
  } catch (err) {
    console.error("Couldn't analyse the finished game", err);
    return null;
  } finally {
    analyses--;
    if (analyses === 0) await chrome.offscreen.closeDocument().catch(() => {});
  }
}

export async function findCard(payload) {
  const game = readGame(payload.game);
  if (!game || game.moves.length < SHORTEST_GAME) return null;
  return (await analyse(payload)) ?? createHookCard(game);
}

export function answerCardRequests() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action !== "FIND_POSTGAME_CARD") return undefined;
    findCard(message.payload).then(sendResponse, (err) => {
      console.error("Couldn't read the finished game", err);
      sendResponse(null);
    });
    return true;
  });
}
