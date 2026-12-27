import { readBoard } from "@/chesscom/board.js";

const GUEST_PATTERN = /^Guest\d+$/;
const GAME_PATH = /^\/(?:live\/|daily\/)?game\//;
const BOT_PATH = /^\/(?:game|play)\/computer(?:\/|$)/;
const USERNAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const NOBODY_TO_LOOK_UP = { opponent: null, opponentColour: null, gameType: null };

export const isChesscomGamePage = (location) => GAME_PATH.test(location.pathname);

export function getChesscomGameInfo(document, location) {
  if (BOT_PATH.test(location.pathname)) return NOBODY_TO_LOOK_UP;
  const board = isChesscomGamePage(location) ? readBoard(document) : null;
  if (!board) return null;

  const { opponent, gameType } = board;
  const canLookUp = gameType !== null && USERNAME_PATTERN.test(opponent.name) && !GUEST_PATTERN.test(opponent.name);
  return canLookUp ? { opponent: opponent.name, opponentColour: opponent.side, gameType } : NOBODY_TO_LOOK_UP;
}

export const isSameGameInfo = (current, latest) =>
  Object.entries(latest).every(([key, value]) => current?.[key] === value);
