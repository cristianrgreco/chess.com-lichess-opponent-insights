import { moveNumber } from "./board.js";
import { hasClocks, lastClock, settledMaterial, SHORTEST_GAME } from "./game.js";
import { findMissedChances } from "./missed.js";

const LONG_THINK_SHARE = 0.15;
const LONGEST_THINK_SECONDS = 8;
const CLOSE_FINISH_SECONDS = 10;
const PIECE_STRENGTHS = { q: 94, r: 84, b: 72, n: 72 };
const RESULT_CHANGES = { mine: { won: -6, drew: 0, lost: 0 }, theirs: { won: 1, drew: 1, lost: -8 } };

const strongest = (hooks) => hooks.reduce((best, hook) => (hook.strength > best.strength ? hook : best));

function findHooks(game) {
  if (game.moves.length < SHORTEST_GAME) return [];
  return [questionHook(game), ...missedChanceHooks(game), ...finishHooks(game), ...thinkingHooks(game)];
}

export function findHook(game) {
  const hooks = findHooks(game);
  return hooks.length ? strongest(hooks) : null;
}

export function findFact(game) {
  const facts = findHooks(game).filter((hook) => !isMissedPiece(hook));
  return facts.length ? strongest(facts) : null;
}

const MISSED_PIECES = ["missedPiece", "theyMissedPiece"];
const ABOUT_ONE_MOVE = ["missedMate", "theyMissedMate", ...MISSED_PIECES, "hugeThink", "longThink"];

export const isAboutOneMove = (hook) => ABOUT_ONE_MOVE.includes(hook?.kind);
export const isMissedPiece = (hook) => MISSED_PIECES.includes(hook?.kind);

function missedChanceHooks(game) {
  return findMissedChances(game).map(({ type, ply, mine, number, played, piece, by, best }) => {
    if (type === "mate") {
      const strength = mine ? 99 : game.result === "won" ? 96 : 80;
      return { kind: mine ? "missedMate" : "theyMissedMate", strength, ply, number, played };
    }
    const change = RESULT_CHANGES[mine ? "mine" : "theirs"][game.result];
    return {
      kind: mine ? "missedPiece" : "theyMissedPiece",
      strength: PIECE_STRENGTHS[piece] + change,
      ply,
      number,
      played,
      piece,
      by,
      arrow: best,
    };
  });
}

function finishHooks(game) {
  const { result, ending, moves } = game;
  if (!hasClocks(game) || ending !== "time" || result === "drew") return [];
  const ply = moves.length;
  const seconds = lastClock(game, result === "won");
  const material = settledMaterial(game).at(-1);
  const hooks = [];

  if (result === "lost" && material >= 2) {
    hooks.push({ kind: "clockRanOutAhead", strength: 93, ply, material, seconds });
  }
  if (seconds <= CLOSE_FINISH_SECONDS) {
    hooks.push({ kind: result === "won" ? "closeWin" : "closeLoss", strength: 61, ply, seconds });
  }
  return hooks;
}

function thinkingHooks(game) {
  const { result, ending, moves, initial, timeControl } = game;
  if (!(initial > 0)) return [];
  const last = moves.length;
  const yours = lastClock(game, true);
  const hooks = [];

  if (result === "lost" && ending !== "time" && yours / initial >= 0.7) {
    const kind = ending === "resignation" ? "resignedWithTime" : "lostWithTime";
    hooks.push({ kind, strength: 66, ply: last, left: yours, initial });
  }

  const yourThink = longestThink(moves, true);
  if (yourThink && yourThink.spent >= LONGEST_THINK_SECONDS && yourThink.spent / initial >= LONG_THINK_SHARE) {
    const share = yourThink.spent / initial;
    hooks.push({
      kind: share >= 0.3 ? "hugeThink" : "longThink",
      strength: share >= 0.3 ? 78 : 60,
      ply: yourThink.ply,
      number: moveNumber(yourThink.ply),
      seconds: yourThink.spent,
      ...(share >= 0.3 && { share: share >= 0.55 ? "overHalf" : share >= 0.45 ? "half" : "third" }),
    });
  }
  const theirThink = longestThink(moves, false);
  const isLastMove = theirThink && last - theirThink.ply <= 3;
  if (result === "won" && ending !== "time" && isLastMove && theirThink.spent / timeControl.initial >= 0.25) {
    hooks.push({
      kind: "theyThoughtThenLost",
      strength: 63,
      ply: last,
      number: moveNumber(theirThink.ply),
      seconds: theirThink.spent,
    });
  }
  return hooks;
}

function longestThink(moves, mine) {
  const thinks = moves.filter((move) => move.mine === mine && move.ply > 1);
  return thinks.length ? thinks.reduce((longest, move) => (move.spent > longest.spent ? move : longest)) : null;
}

function questionHook(game) {
  const { result, moves } = game;
  return {
    kind: { won: "whatWon", lost: "whereTurned", drew: "couldWin" }[result],
    strength: 0,
    ply: moves.length,
    moves: Math.ceil(moves.length / 2),
    ...(hasClocks(game) && { yourClock: lastClock(game, true), theirClock: lastClock(game, false) }),
  };
}
