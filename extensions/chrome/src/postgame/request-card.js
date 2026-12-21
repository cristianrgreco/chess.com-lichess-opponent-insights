import { toFlag, USUAL_COLOURS } from "@site/board-colours.js";
import { readBoardColours } from "@/postgame/read-board-colours.js";
import { locale } from "@/shared/i18n.js";

export async function requestCard(game) {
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
  }
}

export function stopAnalysis() {
  chrome.runtime.sendMessage({ action: "STOP_POSTGAME_ANALYSIS" }).catch(() => {});
}
