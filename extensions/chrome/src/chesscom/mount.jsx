import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import { isChesscomGamePage } from "@/chesscom/game-info.js";
import { renderPanel } from "@/shared/render-panel.jsx";

const GAME_CHECK_INTERVAL_MS = 100;

export function mountOnChesscom() {
  if (!isChesscomGamePage(document.location)) {
    setTimeout(mountOnChesscom, GAME_CHECK_INTERVAL_MS);
    return;
  }

  const container = document.createElement("div");
  document.body.appendChild(container);
  renderPanel(container, <ChesscomPageWrapper />);
}
