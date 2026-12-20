import { locale } from "@/shared/i18n.js";

export async function requestCard(game) {
  try {
    return await chrome.runtime.sendMessage({ action: "FIND_POSTGAME_CARD", payload: { game, language: locale } });
  } catch (err) {
    console.log("Couldn't ask for the postgame card", err);
    return null;
  }
}

export function stopAnalysis() {
  chrome.runtime.sendMessage({ action: "STOP_POSTGAME_ANALYSIS" }).catch(() => {});
}
