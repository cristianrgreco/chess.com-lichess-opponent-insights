import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import LichessApp from "./lichess/LichessApp";
import ChesscomPageWrapper from "./chesscom/ChesscomPageWrapper";
import { getLichessGameInfo, isLichessGamePage } from "./lichess/game-info.js";
import { isChesscomGamePage } from "./chesscom/game-info.js";

if (document.location.hostname === "lichess.org" && isLichessGamePage(document)) {
  renderLichessApp();
} else if (document.location.hostname === "www.chess.com") {
  // Chess.com is a single-page app, so wait until the user navigates to a game
  const interval = setInterval(() => {
    if (isChesscomGamePage(document.location)) {
      clearInterval(interval);
      renderChesscomApp();
    }
  }, 1000);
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

function renderChesscomApp() {
  const rootDiv = document.createElement("div");
  document.body.appendChild(rootDiv);

  const port = chrome.runtime.connect({ name: "ca-port" });
  ReactDOM.createRoot(rootDiv).render(
    <React.StrictMode>
      <ChesscomPageWrapper port={port} />
    </React.StrictMode>,
  );
}
