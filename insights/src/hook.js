import { moveNumber } from "./board.js";
import { hasClocks, lastClock, settledMaterial } from "./game.js";
import { findMissedChances } from "./missed.js";

const SHORTEST_GAME = 10;
const LONG_THINK_SHARE = 0.15;
const LONGEST_THINK_SECONDS = 8;
const CLOSE_FINISH_SECONDS = 10;
const PIECE_STRENGTHS = { q: 94, r: 84, b: 72, n: 72 };
const RESULT_CHANGES = { mine: { won: -6, drew: 0, lost: 0 }, theirs: { won: 1, drew: 1, lost: -8 } };

export function findHook(game) {
  if (game.moves.length < SHORTEST_GAME) return null;
  const material = settledMaterial(game);
  const hooks = [
    ...missedChanceHooks(game),
    ...clockHooks(game, material),
    ...materialHooks(game, material),
    questionHook(game),
  ];
  return hooks.reduce((best, hook) => (hook.strength > best.strength ? hook : best));
}

const MISSED_PIECES = ["missedPiece", "theyMissedPiece"];
const ABOUT_YOUR_LOSS = ["lostQueen", "heldUntil", "aheadUntil"];
const ABOUT_ONE_MOVE = ["missedMate", "theyMissedMate", ...MISSED_PIECES, ...ABOUT_YOUR_LOSS, "hugeThink", "longThink"];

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

function clockHooks(game, material) {
  if (!hasClocks(game)) return [];
  const { result, ending, moves, initial, timeControl } = game;
  if (!(initial > 0)) return clockFinishes(game, material);
  const last = moves.length;
  const yours = lastClock(game, true);
  const theirs = lastClock(game, false);
  const hooks = [];

  if (ending === "time" && result === "lost" && material.at(-1) >= 2) {
    hooks.push({ kind: "clockRanOutAhead", strength: 93, ply: last, material: material.at(-1), seconds: theirs });
  }
  if (ending === "time" && result !== "drew") {
    const seconds = result === "won" ? yours : theirs;
    if (seconds <= CLOSE_FINISH_SECONDS) {
      hooks.push({ kind: result === "won" ? "closeWin" : "closeLoss", strength: 61, ply: last, seconds });
    }
  }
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
      ...(share >= 0.3 && { share: share >= 0.45 ? "half" : "third" }),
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

function clockFinishes(game, material) {
  return clockHooks(
    { ...game, initial: Infinity, timeControl: { ...game.timeControl, initial: Infinity } },
    material,
  ).filter(({ kind }) => ["clockRanOutAhead", "closeWin", "closeLoss"].includes(kind));
}

function longestThink(moves, mine) {
  const thinks = moves.filter((move) => move.mine === mine && move.ply > 1);
  return thinks.length ? thinks.reduce((longest, move) => (move.spent > longest.spent ? move : longest)) : null;
}

function materialHooks({ result, ending, moves }, material) {
  const last = material.length - 1;
  const hooks = [];
  const most = Math.max(...material);
  const least = Math.min(...material);

  const queenLoss = moves.find(
    ({ ply, mine, captured }) =>
      !mine && captured === "q" && material[Math.min(last, ply + 2)] - material[Math.max(0, ply - 1)] <= -4,
  );
  if (queenLoss && result !== "won") {
    hooks.push({ kind: "lostQueen", strength: 80, ...yourMoveBefore(moves, queenLoss.ply) });
  }
  if (result === "won" && least <= -3 && ending !== "time") {
    const ply = material.lastIndexOf(least);
    hooks.push({ kind: "comeback", strength: 76 - least, ply, number: moveNumber(ply), material: -least });
  }
  const lastAhead = material.findLastIndex((balance) => balance >= 2);
  if (result !== "won" && ending !== "time" && most >= 2 && material[last] <= 0 && lastAhead < last) {
    const ahead = Math.max(...material.slice(0, lastAhead + 1));
    hooks.push({
      kind: "aheadUntil",
      strength: 62 + ahead * 3,
      ...yourMoveBefore(moves, lastAhead),
      material: ahead,
    });
  }
  return [...hooks, ...turningMaterial(result, moves, material)];
}

function yourMoveBefore(moves, ply) {
  const yours = moves[ply].mine ? ply : Math.max(0, ply - 1);
  return { ply: yours, number: moveNumber(yours) };
}

function turningMaterial(result, moves, material) {
  const direction = { won: 1, lost: -1, drew: 0 }[result];
  const last = material.length - 1;
  if (direction === 0 || material[last] * direction < 2) return [];
  const start = material.findLastIndex((balance) => balance * direction < 2) + 1;
  const wasLevelBefore = material.slice(0, start).every((balance) => balance * direction < 3);
  if (start <= 1 || start >= last || !wasLevelBefore) return [];

  const change = (material[start + 1] - material[start - 1]) * direction;
  const ply = start - 1;
  return [
    {
      kind: direction > 0 ? "aheadForGood" : "heldUntil",
      strength: 65,
      ...(direction > 0 ? { ply, number: moveNumber(ply) } : yourMoveBefore(moves, ply)),
      size:
        change >= 8 ? "queen" : change >= 5 && change <= 6 ? "rook" : change >= 3 && change <= 4 ? "piece" : "material",
    },
  ];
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
