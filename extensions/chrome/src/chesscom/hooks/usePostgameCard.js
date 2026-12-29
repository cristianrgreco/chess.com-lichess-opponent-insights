import { useEffect, useState } from "react";
import { watchBoard } from "@/chesscom/board.js";
import {
  getChesscomGameId,
  identifyFinishedGame,
  numberFinishedGame,
  readFinishedChesscomGame,
} from "@/chesscom/finished-game.js";
import { createCardAfterAnUpdate } from "@/postgame/create-link-card.js";
import { requestCard, stopAnalysis } from "@/postgame/request-card.js";

const SETTLING_MS = 500;
const READING = { isReading: true };

export default function usePostgameCard() {
  const [card, setCard] = useState(null);

  useEffect(() => {
    let finished = null;
    let shownId = null;
    let timer = null;

    function forgetGame() {
      stopAnalysis();
      clearTimeout(timer);
      shownId = null;
      setCard(null);
    }

    async function readGame(id) {
      const game = readFinishedChesscomGame(document, finished);
      if (!game) {
        console.log("No postgame card, because this doesn't look like a game of yours");
        return;
      }
      const show = (latest) => shownId === id && setCard(latest);
      show((await requestCard(game, () => show(READING))) ?? (await createCardAfterAnUpdate(game)));
    }

    function check() {
      const id = getChesscomGameId(document.location);
      if (id === null) return;
      finished = numberFinishedGame(finished, { id, game: identifyFinishedGame(document) });
      const isAtItsAddress = finished?.id === id;
      if (shownId !== null && (!isAtItsAddress || id !== shownId)) forgetGame();
      if (isAtItsAddress && shownId === null) {
        shownId = id;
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
