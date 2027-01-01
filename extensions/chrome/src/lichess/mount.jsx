import LichessApp from "@/lichess/LichessApp.jsx";
import LichessFinishedGame from "@/lichess/LichessFinishedGame.jsx";
import { getLichessGameInfo, isLichessGamePage, readOwnFinishedGame } from "@/lichess/game-info.js";
import { CONNECTION, findConnection } from "@/lichess/hooks/useLichessAuth.js";
import { findCardShownBefore, findFirstCard } from "@/lichess/hooks/usePostgameCard.js";
import { readSavedTab } from "@/lichess/hooks/useSavedTab.js";
import { renderPanel } from "@/shared/render-panel.jsx";

const FINISHED_GAME = "ca_finished_game";

export async function mountOnLichess() {
  await (isLichessGamePage(document) ? mountBesideGame() : mountBesideFinishedGame());
}

async function mountBesideGame() {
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

  const [savedConnection, savedTab, firstCard] = await Promise.all([
    findConnection(),
    readSavedTab(),
    findFirstCard(gameInfo),
  ]);
  renderPanel(
    container,
    <LichessApp gameInfo={gameInfo} savedConnection={savedConnection} savedTab={savedTab} firstCard={firstCard} />,
  );
}

async function mountBesideFinishedGame() {
  const game = readOwnFinishedGame(document);
  if (!game) return;

  const [{ state }, firstCard] = await Promise.all([findConnection(), findCardShownBefore(game)]);
  if (state !== CONNECTION.connected) return;

  const container = document.createElement("div");
  container.className = FINISHED_GAME;
  document.querySelector(".analyse__side .game__meta").insertAdjacentElement("afterend", container);
  replaceCopiesOf(container);
  renderPanel(container, <LichessFinishedGame {...game} firstCard={firstCard} />);
}

function replaceCopiesOf(container) {
  new MutationObserver(() => {
    if (!container.isConnected) document.querySelector(`.${FINISHED_GAME}`)?.replaceWith(container);
  }).observe(document.body, { childList: true, subtree: true });
}
