import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { getChesscomGameInfo, isSameGameInfo } from "@/chesscom/game-info.js";

export default function ChesscomPageWrapper({ port }) {
  const [gameInfo, setGameInfo] = useState(null);

  useEffect(() => {
    function updateGameInfo() {
      const latestGameInfo = getChesscomGameInfo(document);
      if (latestGameInfo) {
        setGameInfo((currentGameInfo) => {
          if (isSameGameInfo(currentGameInfo, latestGameInfo)) {
            return currentGameInfo;
          }
          console.log("Game info", latestGameInfo);
          return latestGameInfo;
        });
      }
    }

    updateGameInfo();

    // Chess.com is a single-page app: watch for a new game starting, whether the player elements are updated in
    // place or replaced
    console.log("Starting mutation observer");
    const observer = new MutationObserver(updateGameInfo);
    observer.observe(document.body, { characterData: true, childList: true, subtree: true });

    return () => {
      console.log("Removing mutation observer");
      observer.disconnect();
    };
  }, []);

  // Until a game starts, and against a guest, show nothing. Between games, keep showing the last opponent.
  if (gameInfo === null || gameInfo.opponentIsGuest) {
    return null;
  }
  return <ChesscomApp port={port} gameInfo={gameInfo} />;
}
