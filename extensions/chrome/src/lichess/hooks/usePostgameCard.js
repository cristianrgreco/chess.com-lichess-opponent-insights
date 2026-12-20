import { useEffect, useState } from "react";
import { fetchFinishedLichessGame, isLichessGameOver } from "@/lichess/finished-game.js";
import { POSTGAME_ENABLED } from "@/postgame/config.js";
import { requestCard } from "@/postgame/request-card.js";

export default function usePostgameCard({ opponentColour }) {
  const [isOver, setIsOver] = useState(false);
  const [card, setCard] = useState(null);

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
    fetchFinishedLichessGame({ location: document.location, opponentColour }, controller.signal)
      .then((game) => game && requestCard(game))
      .then((found) => !controller.signal.aborted && setCard(found ?? null))
      .catch((err) => !controller.signal.aborted && console.log("Couldn't read the finished game", err));
    return () => controller.abort();
  }, [isOver, opponentColour]);

  return card;
}
