import { useEffect, useState } from "react";
import { SHORTEST_GAME } from "@insights/board.js";
import { watchBoard } from "@/chesscom/board.js";
import { getChesscomGameId, isChesscomGameOver, readFinishedChesscomGame } from "@/chesscom/finished-game.js";
import { canRequestCards, requestCard, stopAnalysis } from "@/postgame/request-card.js";

const SETTLING_MS = 500;
const READING = { isReading: true };

export default function usePostgameCard() {
  const [card, setCard] = useState(null);

  useEffect(() => {
    let finishedId = null;
    let timer = null;

    function forgetGame() {
      stopAnalysis();
      clearTimeout(timer);
      finishedId = null;
      setCard(null);
    }

    async function readGame(id) {
      if (!canRequestCards()) return;
      const game = readFinishedChesscomGame(document, document.location);
      if (!game) {
        console.log("No postgame card, because this doesn't look like a game of yours");
        return;
      }
      if (game.moves.length < SHORTEST_GAME) return;
      setCard(READING);
      const found = await requestCard(game);
      if (finishedId === id) setCard(found ?? null);
    }

    function check() {
      const id = getChesscomGameId(document.location);
      if (id === null) return;
      const isOver = isChesscomGameOver(document);
      if (finishedId !== null && (!isOver || id !== finishedId)) forgetGame();
      if (isOver && finishedId === null) {
        finishedId = id;
        timer = setTimeout(() => readGame(id), SETTLING_MS);
      }
    }

    check();
    const stopWatching = watchBoard(check);
    return () => {
      stopWatching();
      clearTimeout(timer);
      stopAnalysis();
    };
  }, []);

  return card;
}
