import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { watchBoard } from "@/chesscom/board.js";
import { getChesscomGameInfo, isSameGameInfo } from "@/chesscom/game-info.js";
import useSavedOpen from "@/chesscom/hooks/useSavedOpen.js";

export default function ChesscomPageWrapper({ savedOpen }) {
  const [gameInfo, setGameInfo] = useState(null);
  const [keepsOpen, saveOpen] = useSavedOpen(savedOpen);

  useEffect(() => {
    function updateGameInfo() {
      const latest = getChesscomGameInfo(document, document.location);
      if (latest) setGameInfo((current) => (isSameGameInfo(current, latest) ? current : latest));
    }

    updateGameInfo();
    return watchBoard(updateGameInfo);
  }, []);

  return gameInfo?.opponent ? <ChesscomApp gameInfo={gameInfo} savedOpen={keepsOpen} saveOpen={saveOpen} /> : null;
}
