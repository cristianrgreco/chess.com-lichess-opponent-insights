import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { getChesscomGameInfo, isChesscomBotGame, isSameGameInfo } from "@/chesscom/game-info.js";

export default function ChesscomPageWrapper() {
  const [gameInfo, setGameInfo] = useState(null);
  const [keepOpen, setKeepOpen] = useState(false);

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

    console.log("Starting mutation observer");
    const observer = new MutationObserver(updateGameInfo);
    observer.observe(document.body, { characterData: true, childList: true, subtree: true });

    return () => {
      console.log("Removing mutation observer");
      observer.disconnect();
    };
  }, []);

  if (gameInfo === null || !gameInfo.canLookUpOpponent || isChesscomBotGame(document.location)) {
    return null;
  }
  const gameKey = [gameInfo.user, gameInfo.opponent, gameInfo.opponentColour, gameInfo.gameType].join("/");
  return <ChesscomApp key={gameKey} gameInfo={gameInfo} keepOpen={keepOpen} onToggle={setKeepOpen} />;
}
