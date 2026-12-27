import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { getChesscomGameInfo, hasGameInfoChanged } from "@/chesscom/game-info.js";

export default function ChesscomPageWrapper() {
  const [gameInfo, setGameInfo] = useState(null);

  useEffect(() => {
    let current = null;

    function updateGameInfo() {
      const latest = getChesscomGameInfo(document, document.location, current?.gameType);
      if (!latest || !hasGameInfoChanged(current, latest)) return;
      console.log("Game info", latest);
      current = latest;
      setGameInfo(latest);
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
