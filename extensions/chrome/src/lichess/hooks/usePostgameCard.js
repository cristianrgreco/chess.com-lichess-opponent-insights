import { useEffect, useState } from "react";
import { otherSide, SHORTEST_GAME } from "@insights/board.js";
import {
  fetchFinishedLichessGame,
  getLichessGameId,
  hasFinishedWithEnoughMoves,
  isLichessGameOver,
} from "@/lichess/finished-game.js";
import { createLinkCard } from "@/postgame/create-link-card.js";
import { canRequestCards, findShownCard, OPENING, requestCard } from "@/postgame/request-card.js";

const READING = { isReading: true };

const isTooShort = ({ export: { moves = "" } }) => moves.split(" ").length < SHORTEST_GAME;

async function findCard({ location, opponentColour }, { signal, onReading }) {
  const link = () => {
    const id = getLichessGameId(location);
    return id && createLinkCard({ site: "lichess", id, side: otherSide(opponentColour) });
  };
  try {
    const game = await fetchFinishedLichessGame({ location, opponentColour }, signal);
    if (!game) return link();
    if (isTooShort(game)) return null;
    return (await requestCard(game, onReading)) ?? link();
  } catch (err) {
    console.log("Couldn't read the finished game", err);
    return link();
  }
}

const findKeptCard = ({ opponentColour }) =>
  findShownCard({ site: "lichess", id: getLichessGameId(document.location), side: otherSide(opponentColour) });

export async function findCardShownBefore(gameInfo) {
  const card = await findKeptCard(gameInfo);
  return card?.isReading ? null : card;
}

export const findFirstCard = async (gameInfo) =>
  (await findKeptCard(gameInfo)) ?? (hasFinishedWithEnoughMoves(document) ? OPENING : null);

export default function usePostgameCard({ opponentColour, isSignedOut, firstCard, hasFinished = firstCard !== null }) {
  const [isOver, setIsOver] = useState(hasFinished);
  const [card, setCard] = useState(firstCard);
  const isShown = firstCard !== null && !firstCard.isReading;

  useEffect(() => {
    if (isOver) return undefined;
    const check = () => isLichessGameOver(document) && canRequestCards() && setIsOver(true);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isOver]);

  useEffect(() => {
    if (!isOver || isSignedOut || isShown) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    const show = (latest) => !signal.aborted && setCard(latest);
    findCard({ location: document.location, opponentColour }, { signal, onReading: () => show(READING) }).then(show);
    return () => controller.abort();
  }, [isOver, isSignedOut, isShown, opponentColour]);

  return isSignedOut ? null : card;
}
