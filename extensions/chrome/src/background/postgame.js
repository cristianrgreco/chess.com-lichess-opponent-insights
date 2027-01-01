import { SHORTEST_GAME } from "@insights/game.js";
import { createFactCard, createSettledCard } from "@/postgame/create-card.js";
import { findKeptCard, keepCard } from "@/postgame/kept-cards.js";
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

const reasonToOpenIt = () => {
  const { WORKERS, BLOBS } = chrome.offscreen.Reason;
  return WORKERS ?? BLOBS;
};

const openAnalysisPage = () =>
  onPage(async () => {
    if (await chrome.offscreen.hasDocument()) return;
    await chrome.offscreen.createDocument({
      url: ANALYSIS_PAGE,
      reasons: [reasonToOpenIt()],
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

const tellPage = ({ tabId, documentId }, message) =>
  chrome.tabs.sendMessage(tabId, message, { documentId }).catch(() => {});

async function analyse(payload, { page, signal }) {
  if (signal.aborted) return STOPPED;
  analyses++;
  try {
    tellPage(page, { action: "POSTGAME_READING" });
    await openAnalysisPage();
    if (signal.aborted) return STOPPED;
    return await Promise.race([askEngine({ ...payload, page }), giveUpAfter(LONGEST_ANALYSIS_MS), whenStopped(signal)]);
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

async function createCard(game, payload, request) {
  const settled = createSettledCard(game);
  const { card, why } = settled ? { card: settled } : await analyse(payload, request);
  if (!card) return addOrigin(createFactCard(game), why);
  const created = addOrigin(card);
  await keepCard(game, payload.language, created);
  return created;
}

export async function findCard(payload, page) {
  const game = readGame(payload.game);
  if (!game || game.moves.length < SHORTEST_GAME) return null;
  const controller = new AbortController();
  const { signal } = controller;
  const request = { page, stop: () => controller.abort() };
  requests.add(request);
  try {
    return (await findKeptCard(game, payload.language)) ?? (await createCard(game, payload, { page, signal }));
  } finally {
    requests.delete(request);
  }
}

const stopAnalysesOf = (documentId) =>
  requests.forEach((request) => {
    if (request.page.documentId === documentId) request.stop();
  });

export function answerCardRequests() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "STOP_POSTGAME_ANALYSIS") {
      stopAnalysesOf(sender.documentId);
      return undefined;
    }
    if (message.action === "POSTGAME_PROGRESS") {
      const { page, ...progress } = message;
      tellPage(page, progress);
      return undefined;
    }
    if (message.action !== "FIND_POSTGAME_CARD") return undefined;
    findCard(message.payload, { tabId: sender.tab.id, documentId: sender.documentId }).then(sendResponse, (err) => {
      console.error("Couldn't read the finished game", err);
      sendResponse(null);
    });
    return true;
  });
}
