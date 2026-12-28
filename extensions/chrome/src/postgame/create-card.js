import { encodeGame } from "@insights/handoff.js";
import { findFact, findHook, isAboutOneMove, isMissedPiece } from "@insights/hook.js";

const STOCKFISH = "stockfish";
const RULES = "rules";

const linkTo = (game, reader) =>
  `${import.meta.env.VITE_SITE_URL}/${game.site}/${game.id}#${encodeGame(game)}&card=${reader}`;
const linkToMove = (game, reader, move) => `${linkTo(game, reader)}&from=card&move=${move}`;

function showBoard(game, ply, tone) {
  const last = game.moves[ply - 1];
  return { position: game.positions[ply], played: last ? { uci: last.uci, tone } : null };
}

function showMissedPiece(game, { kind, ply, arrow }) {
  const isYours = kind === "missedPiece";
  return {
    ...showBoard(game, ply + 1, isYours ? "bad" : "good"),
    arrow: { uci: arrow, tone: isYours ? "good" : "bad" },
  };
}

export function createHookCard(game, hook) {
  return {
    hook,
    ...(isMissedPiece(hook)
      ? showMissedPiece(game, hook)
      : { ...showBoard(game, Math.min(hook.ply, game.positions.length - 1), "on"), arrow: null }),
    side: game.side,
    address: `${linkTo(game, STOCKFISH)}&from=card`,
  };
}

const isSettledByTheRules = (hook, { result }) =>
  hook?.kind === "missedMate" || (hook?.kind === "theyMissedMate" && result !== "lost");

export function createSettledCard(game) {
  const hook = findHook(game);
  return isSettledByTheRules(hook, game) ? createHookCard(game, hook) : null;
}

export function createFactCard(game) {
  const fact = findFact(game);
  if (!fact) return null;
  const address = isAboutOneMove(fact) ? linkToMove(game, RULES, fact.ply) : linkTo(game, RULES);
  return { ...createHookCard(game, fact), address };
}

export function createStoryCard(game, { words, ply, tone, move, arrow }) {
  const address = move === null ? linkTo(game, STOCKFISH) : linkToMove(game, STOCKFISH, move);
  return { words, ...showBoard(game, ply, tone), arrow, side: game.side, address };
}
