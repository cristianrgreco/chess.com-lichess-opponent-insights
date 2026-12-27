import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { getChesscomGameInfo, hasGameInfoChanged } from "@/chesscom/game-info.js";

export default function ChesscomPageWrapper() {
  const [gameInfo, setGameInfo] = useState(null);

  useEffect(() => {
    function updateGameInfo() {
      const latestGameInfo = getChesscomGameInfo(document, document.location);
      if (latestGameInfo) {
        setGameInfo((currentGameInfo) => {
          if (!hasGameInfoChanged(currentGameInfo, latestGameInfo)) {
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
    navigation.addEventListener("currententrychange", updateGameInfo);

    return () => {
      console.log("Removing mutation observer");
      observer.disconnect();
      navigation.removeEventListener("currententrychange", updateGameInfo);
    };
  }, []);

  return gameInfo?.canLookUpOpponent ? <ChesscomApp gameInfo={gameInfo} /> : null;
}
