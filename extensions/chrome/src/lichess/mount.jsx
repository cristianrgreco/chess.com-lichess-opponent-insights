import LichessApp from "@/lichess/LichessApp.jsx";
import LichessFinishedGame from "@/lichess/LichessFinishedGame.jsx";
import { getLichessGameInfo, isLichessGamePage, readOwnFinishedGame } from "@/lichess/game-info.js";
import { renderPanel } from "@/shared/render-panel.jsx";

export function mountOnLichess() {
  if (isLichessGamePage(document)) {
    mountBesideGame();
  } else {
    mountBesideFinishedGame();
  }
}

function mountBesideGame() {
  const gameInfo = getLichessGameInfo(document);
  if (!gameInfo) {
    console.log("No Lichess game found on the page");
    return;
  }

  const container = document.createElement("div");
  const chat = document.querySelector(".mchat");
  if (chat) {
    chat.insertAdjacentElement("beforebegin", container);
  } else {
    const side = document.querySelector(".round__side");
    if (!side) {
      console.log("Nowhere to render on the Lichess page");
      return;
    }
    side.appendChild(container);
  }

  renderPanel(container, <LichessApp gameInfo={gameInfo} />);
}

function mountBesideFinishedGame() {
  const game = readOwnFinishedGame(document);
  if (!game) return;

  const container = document.createElement("div");
  document.querySelector(".analyse__side .game__meta").insertAdjacentElement("afterend", container);
  renderPanel(container, <LichessFinishedGame {...game} />);
}
