import { useEffect, useState } from "react";
import { fetchFinishedLichessGame, isLichessGameOver } from "@/lichess/finished-game.js";
import { POSTGAME_ENABLED } from "@/postgame/config.js";
import { requestCard, stopAnalysis } from "@/postgame/request-card.js";

const READING = { isReading: true };

export default function usePostgameCard({ opponentColour }) {
  const [isOver, setIsOver] = useState(false);
  const [found, setFound] = useState(undefined);

  useEffect(() => {
    if (!POSTGAME_ENABLED) return undefined;
    if (!isLichessGameOver(document)) stopAnalysis();
    window.addEventListener("pagehide", stopAnalysis);
    return () => window.removeEventListener("pagehide", stopAnalysis);
  }, []);

  useEffect(() => {
    if (!POSTGAME_ENABLED || isOver) return undefined;
    const check = () => isLichessGameOver(document) && setIsOver(true);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isOver]);

  useEffect(() => {
    if (!isOver) return undefined;
    const controller = new AbortController();
    const settle = (card) => !controller.signal.aborted && setFound(card ?? null);
    fetchFinishedLichessGame({ location: document.location, opponentColour }, controller.signal)
      .then((game) => game && requestCard(game))
      .then(settle, (err) => {
        console.log("Couldn't read the finished game", err);
        settle(null);
      });
    return () => controller.abort();
  }, [isOver, opponentColour]);

  if (!isOver) return null;
  return found === undefined ? READING : found;
}
