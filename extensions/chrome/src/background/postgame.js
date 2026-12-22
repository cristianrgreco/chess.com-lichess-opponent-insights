import { SHORTEST_GAME } from "@insights/game.js";
import { createFactCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";

const ANALYSIS_PAGE = "src/offscreen/index.html";
const LONGEST_ANALYSIS_MS = 30_000;

const requests = new Set();
let analyses = 0;
let pageSteps = Promise.resolve();

const giveUpAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve(null), ms));

const whenStopped = (signal) =>
  new Promise((resolve) => signal.addEventListener("abort", () => resolve(null), { once: true }));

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

async function analyse(payload, { tabId, signal }) {
  analyses++;
  try {
    await openAnalysisPage();
    if (signal.aborted) return null;
    return await Promise.race([
      chrome.runtime.sendMessage({ action: "ANALYSE_FINISHED_GAME", payload: { ...payload, tabId } }),
      giveUpAfter(LONGEST_ANALYSIS_MS),
      whenStopped(signal),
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
  const controller = new AbortController();
  const { signal } = controller;
  const request = { tabId, stop: () => controller.abort() };
  requests.add(request);
  try {
    const card = (await analyse(payload, { tabId, signal })) ?? createFactCard(game);
    return card && { ...card, isWon: game.result === "won" };
  } finally {
    requests.delete(request);
  }
}

const stopAnalysesOf = (tabId) =>
  requests.forEach((request) => {
    if (request.tabId === tabId) request.stop();
  });

export function answerCardRequests() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "STOP_POSTGAME_ANALYSIS") {
      stopAnalysesOf(sender.tab?.id ?? null);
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
