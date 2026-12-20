import { useEffect, useState } from "react";
import {
  getChesscomGameId,
  isChesscomGameOver,
  isPlayingOnChesscom,
  readFinishedChesscomGame,
} from "@/chesscom/finished-game.js";
import { POSTGAME_ENABLED } from "@/postgame/config.js";
import { requestCard, stopAnalysis } from "@/postgame/request-card.js";

const SETTLING_MS = 500;
const READING = { isReading: true };

export default function usePostgameCard() {
  const [card, setCard] = useState(null);

  useEffect(() => {
    if (!POSTGAME_ENABLED) return undefined;
    let playedId = null;
    let finishedId = null;
    let timer = null;

    async function readGame(id) {
      const game = readFinishedChesscomGame(document, document.location, { wasPlaying: playedId === id });
      if (!game) {
        console.log("No postgame card, because this doesn't look like a game of yours");
        return;
      }
      setCard(READING);
      const found = await requestCard(game);
      if (finishedId === id) setCard(found ?? null);
    }

    function check() {
      const id = getChesscomGameId(document.location);
      if (id === null) return;
      if (isPlayingOnChesscom(document) && playedId !== id) {
        playedId = id;
        stopAnalysis();
      }
      const isOver = isChesscomGameOver(document);
      if (finishedId !== null && (!isOver || id !== finishedId)) {
        clearTimeout(timer);
        finishedId = null;
        setCard(null);
      }
      if (isOver && finishedId === null) {
        finishedId = id;
        timer = setTimeout(() => readGame(id), SETTLING_MS);
      }
    }

    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { characterData: true, childList: true, subtree: true });
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return card;
}
