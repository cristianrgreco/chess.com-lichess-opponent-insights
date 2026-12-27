import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import { isChesscomGamePage } from "@/chesscom/game-info.js";
import { renderPanel } from "@/shared/render-panel.jsx";

export function mountOnChesscom() {
  if (!isChesscomGamePage(document.location)) {
    navigation.addEventListener("currententrychange", mountOnChesscom, { once: true });
    return;
  }

  const container = document.createElement("div");
  document.body.appendChild(container);
  renderPanel(container, <ChesscomPageWrapper />);
}
