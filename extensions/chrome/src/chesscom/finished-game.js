import { readBoard } from "@/chesscom/board.js";

const CLOCK_ROUNDING_SECONDS = 1;
const WINNERS = { "1-0": "white", "0-1": "black" };
const ENDINGS = {
  agreement: "agreement",
  checkmate: "checkmate",
  repetition: "repetition",
  resignation: "resignation",
  stalemate: "stalemate",
  timeout: "time",
};

export const getChesscomGameId = (location) => location.pathname.match(/(\d+)\/?$/)?.[1] ?? null;
export const identifyFinishedGame = (document) => identify(readBoard(document));

export function numberFinishedGame(last, { id, game }) {
  if (game === null) return null;
  if (last === null) return { id, game };
  if (id !== last.id) return game === last.game ? last : { id, game };
  const hasOnlySettled = game.startsWith(last.game) || last.game.startsWith(game);
  return hasOnlySettled ? { id, game } : last;
}

export function readFinishedChesscomGame(document, { id, game }) {
  const board = readBoard(document);
  if (!board?.finished || !board.isYourGame || identify(board) !== game) return null;

  const { you, opponent } = board;
  const { result: score, ...played } = board.finished;
  const winner = WINNERS[score];
  const result = !winner ? "drew" : winner === you.side ? "won" : "lost";
  const finalClock = readFinalClock(document, played);
  return {
    site: "chesscom",
    id,
    side: you.side,
    result,
    ending: readEnding(document, { result, lastMove: played.moves.at(-1) ?? "", finalClock }),
    players: { you: withoutSide(you), opponent: withoutSide(opponent) },
    ...played,
    finalClock,
  };
}

function identify(board) {
  if (!board?.finished) return null;
  const { you, opponent, finished } = board;
  const [white, black] = you.side === "white" ? [you, opponent] : [opponent, you];
  return [white.name, black.name, ...finished.moves].join(" ");
}

const withoutSide = ({ name, rating }) => ({ name, rating });

function readFinalClock(document, { moves, clocks = [] }) {
  const sideToMove = moves.length % 2 === 0 ? "white" : "black";
  const text = document.querySelector(`.clock-component.clock-${sideToMove}`)?.textContent;
  const parts = text?.match(/\d+(?:[:.]\d+)+/)?.[0].split(":") ?? [NaN];
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0);
  return seconds <= clocks.at(-2) + CLOCK_ROUNDING_SECONDS ? seconds : null;
}

function readEnding(document, { result, lastMove, finalClock }) {
  const reason = document.querySelector(".game-over-modal-subtitle-text")?.getAttribute("href")?.split("#")[1];
  if (reason) return ENDINGS[reason] ?? "other";
  if (lastMove.endsWith("#")) return "checkmate";
  if (result === "drew" || finalClock === null) return "other";
  return finalClock === 0 ? "time" : "resignation";
}
