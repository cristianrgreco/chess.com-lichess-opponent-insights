import { SHORTEST_GAME } from "@insights/game.js";
import { findKeptCard, keepCard } from "@/background/kept-cards.js";
import { createFactCard, createSettledCard } from "@/postgame/create-card.js";
import { readGame } from "@/postgame/read-game.js";

const ANALYSIS_PAGE = "src/offscreen/index.html";
const LONGEST_ANALYSIS_MS = 240_000;
const [STOPPED, SLOW, FAILED] = ["stopped", "slow", "failed"].map((why) => ({ card: null, why }));

const requests = new Set();
let analyses = 0;
let pageSteps = Promise.resolve();

const giveUpAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve(SLOW), ms));

const whenStopped = (signal) =>
  new Promise((resolve) => signal.addEventListener("abort", () => resolve(STOPPED), { once: true }));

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

async function askEngine(payload) {
  const card = await chrome.runtime.sendMessage({ action: "ANALYSE_FINISHED_GAME", payload });
  return card ? { card } : FAILED;
}

function tellTab(tabId, message) {
  if (tabId !== null) chrome.tabs.sendMessage(tabId, message).catch(() => {});
}

async function analyse(payload, { tabId, signal }) {
  if (signal.aborted) return STOPPED;
  analyses++;
  try {
    tellTab(tabId, { action: "POSTGAME_READING" });
    await openAnalysisPage();
    if (signal.aborted) return STOPPED;
    return await Promise.race([
      askEngine({ ...payload, tabId }),
      giveUpAfter(LONGEST_ANALYSIS_MS),
      whenStopped(signal),
    ]);
  } catch (err) {
    console.error("Couldn't analyse the finished game", err);
    return FAILED;
  } finally {
    analyses--;
    if (analyses === 0) await closeAnalysisPage().catch(() => {});
  }
}

function addOrigin(card, why) {
  if (!card) return null;
  const origin = new URLSearchParams({ version: chrome.runtime.getManifest().version, ...(why && { why }) });
  return { ...card, address: `${card.address}&${origin}` };
}

async function readWithStockfish(game, payload, request) {
  const { card, why } = await analyse(payload, request);
  if (card) await keepCard(game, payload.language, card);
  return addOrigin(card ?? createFactCard(game), why);
}

export async function findCard(payload, tabId = null) {
  const game = readGame(payload.game);
  if (!game || game.moves.length < SHORTEST_GAME) return null;
  const controller = new AbortController();
  const { signal } = controller;
  const request = { tabId, stop: () => controller.abort() };
  requests.add(request);
  try {
    const ready = (await findKeptCard(game, payload.language)) ?? createSettledCard(game);
    return ready ? addOrigin(ready) : await readWithStockfish(game, payload, { tabId, signal });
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
      tellTab(tabId, progress);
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
