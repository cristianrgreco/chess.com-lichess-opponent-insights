import { toFlag, USUAL_COLOURS } from "@site/board/colours.js";
import { findKeptCardByNumber } from "@/postgame/kept-cards.js";
import { shouldAskForRating } from "@/postgame/rating-request.js";
import { findKnownColours, readBoardColours } from "@/postgame/read-board-colours.js";
import { locale } from "@/shared/i18n.js";

export const canRequestCards = () => Boolean(chrome.runtime?.id);

export const OPENING = { isReading: true, isOpening: true };

const CAME_BACK = Symbol("came back");

let requested = 0;

async function askBackground(message) {
  const listening = new AbortController();
  const comeBack = new Promise((resolve) => {
    const listener = ({ persisted }) => persisted && resolve(CAME_BACK);
    window.addEventListener("pageshow", listener, { signal: listening.signal });
  });
  try {
    const answer = await Promise.race([chrome.runtime.sendMessage(message), comeBack]);
    return answer === CAME_BACK ? askBackground(message) : answer;
  } finally {
    listening.abort();
  }
}

async function askForCard(game, onReading) {
  const { onMessage } = chrome.runtime;
  const listener = ({ action }) => {
    if (action === "POSTGAME_READING") onReading();
  };
  onMessage.addListener(listener);
  try {
    return await askBackground({ action: "FIND_POSTGAME_CARD", payload: { game, language: locale } });
  } finally {
    onMessage.removeListener(listener);
  }
}

async function completeCard(findCard, site) {
  const [card, colours] = await Promise.all([findCard, readBoardColours(site)]);
  return card ? addColours(card, colours, site) : null;
}

async function addColours(card, colours, site) {
  const asksForRating = await shouldAskForRating(card);
  return colours
    ? { ...card, asksForRating, colours, address: `${card.address}&board=${toFlag(colours)}` }
    : { ...card, asksForRating, colours: USUAL_COLOURS[site] };
}

export async function findShownCard(game) {
  const card = await findKeptCardByNumber(game, locale);
  if (!card) return null;
  const board = await findKnownColours(game.site);
  if (board) return addColours(card, board.colours, game.site);
  readBoardColours(game.site);
  return OPENING;
}

export async function requestCard(game, onReading) {
  requested++;
  try {
    return await completeCard(askForCard(game, onReading), game.site);
  } catch (err) {
    console.log("Couldn't ask for the postgame card", err);
    return null;
  } finally {
    requested--;
  }
}

export async function stopAnalysis() {
  if (requested === 0 || !canRequestCards()) return;
  try {
    await chrome.runtime.sendMessage({ action: "STOP_POSTGAME_ANALYSIS" });
  } catch (err) {
    console.log("Couldn't stop the analysis", err);
  }
}
