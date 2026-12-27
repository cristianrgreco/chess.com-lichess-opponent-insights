import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { watchBoard } from "@/chesscom/board.js";
import { getChesscomGameInfo, isSameGameInfo } from "@/chesscom/game-info.js";

export default function ChesscomPageWrapper() {
  const [gameInfo, setGameInfo] = useState(null);

  useEffect(() => {
    function updateGameInfo() {
      const latest = getChesscomGameInfo(document, document.location);
      if (latest) setGameInfo((current) => (isSameGameInfo(current, latest) ? current : latest));
    }

    updateGameInfo();
    return watchBoard(updateGameInfo);
  }, []);

  return gameInfo?.opponent ? <ChesscomApp gameInfo={gameInfo} /> : null;
}
