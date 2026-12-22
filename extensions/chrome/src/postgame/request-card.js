import { toFlag, USUAL_COLOURS } from "@site/board-colours.js";
import { readBoardColours } from "@/postgame/read-board-colours.js";
import { locale } from "@/shared/i18n.js";

export const canRequestCards = () => Boolean(chrome.runtime?.id);

let requested = 0;

export async function requestCard(game) {
  requested++;
  try {
    const [card, colours] = await Promise.all([
      chrome.runtime.sendMessage({ action: "FIND_POSTGAME_CARD", payload: { game, language: locale } }),
      readBoardColours(game.site),
    ]);
    if (!card) return null;
    return colours
      ? { ...card, colours, address: `${card.address}&board=${toFlag(colours)}` }
      : { ...card, colours: USUAL_COLOURS[game.site] };
  } catch (err) {
    console.log("Couldn't ask for the postgame card", err);
    return null;
  } finally {
    requested--;
  }
}

async function sendStop(action) {
  if (!canRequestCards()) return;
  try {
    await chrome.runtime.sendMessage({ action });
  } catch (err) {
    console.log("Couldn't stop the analysis", err);
  }
}

export const stopAnalysis = () => sendStop("STOP_POSTGAME_ANALYSIS");

export function stopOwnAnalysis() {
  if (requested > 0) sendStop("STOP_OWN_POSTGAME_ANALYSIS");
}
