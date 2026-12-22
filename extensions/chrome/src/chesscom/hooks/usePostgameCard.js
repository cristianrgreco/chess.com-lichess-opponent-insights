import { useEffect, useState } from "react";
import {
  getChesscomGameId,
  isChesscomGameOver,
  isPlayingOnChesscom,
  readFinishedChesscomGame,
} from "@/chesscom/finished-game.js";
import { canRequestCards, requestCard, stopAnalysis } from "@/postgame/request-card.js";
import { readStored, store } from "@/shared/storage.js";

const OWN_USERNAME = "chesscomUsername";
const SETTLING_MS = 500;
const READING = { isReading: true };

export default function usePostgameCard() {
  const [card, setCard] = useState(null);

  useEffect(() => {
    let playedId = null;
    let isPlaying = false;
    let finishedId = null;
    let timer = null;

    async function readGame(id) {
      if (!canRequestCards()) return;
      const wasPlaying = id !== null && playedId === id;
      const username = await readStored("local", OWN_USERNAME, null);
      if (finishedId !== id) return;
      const game = readFinishedChesscomGame(document, document.location, { wasPlaying, username });
      if (!game) {
        console.log("No postgame card, because this doesn't look like a game of yours");
        return;
      }
      if (wasPlaying) store("local", OWN_USERNAME, game.players.you.name);
      setCard(READING);
      const found = await requestCard(game);
      if (finishedId === id) setCard(found ?? null);
    }

    function check() {
      const id = getChesscomGameId(document.location);
      const wasPlaying = isPlaying;
      isPlaying = isPlayingOnChesscom(document);
      if (isPlaying) playedId = id;
      if (isPlaying && !wasPlaying) {
        stopAnalysis();
        clearTimeout(timer);
        finishedId = null;
        setCard(null);
      }
      if (id === null || isPlaying) return;
      const isOver = isChesscomGameOver(document);
      if (finishedId !== null && (!isOver || id !== finishedId)) {
        stopAnalysis();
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
      stopAnalysis();
    };
  }, []);

  return card;
}
