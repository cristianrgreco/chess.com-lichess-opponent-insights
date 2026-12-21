import { createHookCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";

const ANALYSIS_PAGE = "src/offscreen/index.html";
const LONGEST_ANALYSIS_MS = 30_000;
const SHORTEST_GAME = 10;

let analyses = 0;
let stops = 0;
let pageSteps = Promise.resolve();

const giveUpAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve(null), ms));
const onPage = (step) => (pageSteps = pageSteps.then(step, step));

const openAnalysisPage = () =>
  onPage(async () => {
    if (await chrome.offscreen.hasDocument()) return;
    await chrome.offscreen.createDocument({
      url: ANALYSIS_PAGE,
      reasons: ["WORKERS"],
      justification: "Analyses a game once it has finished",
    });
  });

const closeAnalysisPage = () =>
  onPage(async () => {
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
  });

async function analyse(payload, tabId) {
  analyses++;
  try {
    await openAnalysisPage();
    return await Promise.race([
      chrome.runtime.sendMessage({ action: "ANALYSE_FINISHED_GAME", payload: { ...payload, tabId } }),
      giveUpAfter(LONGEST_ANALYSIS_MS),
    ]);
  } catch (err) {
    console.error("Couldn't analyse the finished game", err);
    return null;
  } finally {
    analyses--;
    if (analyses === 0) await closeAnalysisPage().catch(() => {});
  }
}

export async function findCard(payload, tabId = null) {
  const game = readGame(payload.game);
  if (!game || game.moves.length < SHORTEST_GAME) return null;
  const stopsBefore = stops;
  const card = await analyse(payload, tabId);
  return (stops === stopsBefore && card) || createHookCard(game);
}

export function stopAnalyses() {
  stops++;
  return closeAnalysisPage().catch((err) => console.error("Couldn't stop the analysis", err));
}

export function answerCardRequests() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "STOP_POSTGAME_ANALYSIS") {
      stopAnalyses();
      return undefined;
    }
    if (message.action === "POSTGAME_PROGRESS") {
      const { tabId, ...progress } = message;
      if (tabId !== null) chrome.tabs.sendMessage(tabId, progress).catch(() => {});
      return undefined;
    }
    if (message.action !== "FIND_POSTGAME_CARD") return undefined;
    findCard(message.payload, sender.tab?.id ?? null).then(sendResponse, (err) => {
      console.error("Couldn't read the finished game", err);
      sendResponse(null);
    });
    return true;
  });
}
