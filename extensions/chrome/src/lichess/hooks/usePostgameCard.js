import { useEffect, useState } from "react";
import { SHORTEST_GAME } from "@insights/game.js";
import {
  fetchFinishedLichessGame,
  getLichessGameId,
  isLichessGameOver,
  isPlayingOnLichess,
} from "@/lichess/finished-game.js";
import { createLinkCard } from "@/postgame/create-card.js";
import { canRequestCards, requestCard, stopAnalysis } from "@/postgame/request-card.js";

const READING = { isReading: true };

const isTooShort = ({ export: { moves = "" } }) => moves.split(" ").length < SHORTEST_GAME;

async function findCard({ location, opponentColour }, signal) {
  const link = () => {
    const id = getLichessGameId(location);
    return id && createLinkCard({ site: "lichess", id, side: opponentColour === "white" ? "black" : "white" });
  };
  try {
    const game = await fetchFinishedLichessGame({ location, opponentColour }, signal);
    if (!game) return link();
    return (await requestCard(game)) ?? (isTooShort(game) ? null : link());
  } catch (err) {
    console.log("Couldn't read the finished game", err);
    return link();
  }
}

export default function usePostgameCard({ opponentColour, isSignedOut, hasFinished = false }) {
  const [isOver, setIsOver] = useState(hasFinished);
  const [found, setFound] = useState(undefined);

  useEffect(() => {
    if (isPlayingOnLichess(document)) stopAnalysis();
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
    findCard({ location: document.location, opponentColour }, controller.signal).then(
      (card) => !controller.signal.aborted && setFound(card),
    );
    return () => controller.abort();
  }, [isOver, isSignedOut, opponentColour]);

  if (!isOver || isSignedOut) return null;
  return found === undefined ? READING : found;
}
