import { isPlayingOnChesscom } from "@/chesscom/finished-game.js";
import { isPlayingOnLichess } from "@/lichess/finished-game.js";
import { canRequestCards, stopAnalysis, stopOwnAnalysis } from "@/postgame/request-card.js";

const CHECK_INTERVAL_MS = 250;
const PLAYING_ON = { "lichess.org": isPlayingOnLichess, "www.chess.com": isPlayingOnChesscom };

export function watchGames({ document, location }) {
  const isPlaying = () => PLAYING_ON[location.hostname]?.(document) ?? false;
  let wasPlaying = false;

  function check() {
    const isPlayingNow = isPlaying();
    if (isPlayingNow && !wasPlaying) stopAnalysis();
    wasPlaying = isPlayingNow;
  }

  if (!canRequestCards()) return;
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "IS_GAME_ON") sendResponse(isPlaying());
  });
  check();
  setInterval(check, CHECK_INTERVAL_MS);
  document.defaultView.addEventListener("pagehide", stopOwnAnalysis);
}
