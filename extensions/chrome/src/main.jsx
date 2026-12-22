import React from "react";
import ReactDOM from "react-dom/client";
import LichessApp from "./lichess/LichessApp";
import LichessFinishedGame from "./lichess/LichessFinishedGame";
import ChesscomPageWrapper from "./chesscom/ChesscomPageWrapper";
import { getLichessGameInfo, isLichessGamePage, readOwnFinishedGame } from "./lichess/game-info.js";
import { isChesscomGamePage } from "./chesscom/game-info.js";
import { stopAnalysis } from "./postgame/request-card.js";

const CHESSCOM_GAME_CHECK_INTERVAL_MS = 100;

window.addEventListener("pagehide", stopAnalysis);

if (document.location.hostname === "lichess.org" && isLichessGamePage(document)) {
  renderLichessApp();
} else if (document.location.hostname === "lichess.org") {
  renderLichessFinishedGame();
} else if (document.location.hostname === "www.chess.com") {
  renderChesscomAppOnceInGame();
}

function renderChesscomAppOnceInGame() {
  if (isChesscomGamePage(document.location)) {
    renderChesscomApp();
  } else {
    setTimeout(renderChesscomAppOnceInGame, CHESSCOM_GAME_CHECK_INTERVAL_MS);
  }
}

function renderLichessApp() {
  const gameInfo = getLichessGameInfo(document);
  if (!gameInfo) {
    console.log("No Lichess game found on the page");
    return;
  }

  const rootDiv = document.createElement("div");
  const chat = document.querySelector(".mchat");
  if (chat) {
    chat.insertAdjacentElement("beforebegin", rootDiv);
  } else {
    const side = document.querySelector(".round__side");
    if (!side) {
      console.log("Nowhere to render on the Lichess page");
      return;
    }
    side.appendChild(rootDiv);
  }

  const port = chrome.runtime.connect({ name: "ca-port" });
  ReactDOM.createRoot(rootDiv).render(
    <React.StrictMode>
      <LichessApp port={port} gameInfo={gameInfo} />
    </React.StrictMode>,
  );
}

function renderLichessFinishedGame() {
  const game = readOwnFinishedGame(document);
  if (!game) return;

  const rootDiv = document.createElement("div");
  document.querySelector(".analyse__side .game__meta").insertAdjacentElement("afterend", rootDiv);
  const port = chrome.runtime.connect({ name: "ca-port" });
  ReactDOM.createRoot(rootDiv).render(
    <React.StrictMode>
      <LichessFinishedGame port={port} {...game} />
    </React.StrictMode>,
  );
}

function renderChesscomApp() {
  const rootDiv = document.createElement("div");
  document.body.appendChild(rootDiv);

  ReactDOM.createRoot(rootDiv).render(
    <React.StrictMode>
      <ChesscomPageWrapper />
    </React.StrictMode>,
  );
}
