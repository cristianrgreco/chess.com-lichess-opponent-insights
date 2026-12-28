import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import { isChesscomGamePage } from "@/chesscom/game-info.js";
import { readSavedOpen } from "@/chesscom/hooks/useSavedOpen.js";
import { renderPanel } from "@/shared/render-panel.jsx";

const findGamePage = () =>
  new Promise((resolve) => {
    const check = () => {
      if (!isChesscomGamePage(document.location)) return;
      navigation.removeEventListener("currententrychange", check);
      resolve();
    };
    navigation.addEventListener("currententrychange", check);
    check();
  });

export async function mountOnChesscom() {
  const [savedOpen] = await Promise.all([readSavedOpen(), findGamePage()]);
  const container = document.createElement("div");
  document.body.appendChild(container);
  renderPanel(container, <ChesscomPageWrapper savedOpen={savedOpen} />);
}
