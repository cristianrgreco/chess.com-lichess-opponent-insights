import { useEffect, useState } from "react";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { watchChesscomGame } from "@/chesscom/watch-game.js";

export default function ChesscomPageWrapper() {
  const [gameInfo, setGameInfo] = useState(null);

  useEffect(() => watchChesscomGame(setGameInfo), []);

  return gameInfo?.canLookUpOpponent ? <ChesscomApp gameInfo={gameInfo} /> : null;
}
