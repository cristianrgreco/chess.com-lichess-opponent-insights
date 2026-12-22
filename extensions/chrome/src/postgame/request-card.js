import { toFlag, USUAL_COLOURS } from "@site/board-colours.js";
import { isTimeToAskForRating } from "@/postgame/rating-request.js";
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
    const asksForRating = await isTimeToAskForRating(card);
    return colours
      ? { ...card, asksForRating, colours, address: `${card.address}&board=${toFlag(colours)}` }
      : { ...card, asksForRating, colours: USUAL_COLOURS[game.site] };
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
