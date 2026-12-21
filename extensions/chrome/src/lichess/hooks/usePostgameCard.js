import { useEffect, useState } from "react";
import { fetchFinishedLichessGame, isLichessGameOver } from "@/lichess/finished-game.js";
import { canRequestCards, requestCard, stopAnalysis } from "@/postgame/request-card.js";

const READING = { isReading: true };

export default function usePostgameCard({ opponentColour, isSignedOut }) {
  const [isOver, setIsOver] = useState(false);
  const [found, setFound] = useState(undefined);

  useEffect(() => {
    if (!isLichessGameOver(document)) stopAnalysis();
  }, []);

  useEffect(() => {
    if (isOver) return undefined;
    const check = () => isLichessGameOver(document) && canRequestCards() && setIsOver(true);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isOver]);

  useEffect(() => {
    if (!isOver || isSignedOut) return undefined;
    const controller = new AbortController();
    const settle = (card) => !controller.signal.aborted && setFound(card ?? null);
    fetchFinishedLichessGame({ location: document.location, opponentColour }, controller.signal)
      .then((game) => game && requestCard(game))
      .then(settle, (err) => {
        console.log("Couldn't read the finished game", err);
        settle(null);
      });
    return () => controller.abort();
  }, [isOver, isSignedOut, opponentColour]);

  if (!isOver || isSignedOut) return null;
  return found === undefined ? READING : found;
}
