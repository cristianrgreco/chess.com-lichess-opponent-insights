import { Chess } from "chess.js";
import { opposite, PIECE_VALUES, piecesOf } from "../../src/board.js";
import { settledMaterial } from "../../src/game.js";

const isMate = (san) => san.endsWith("#");

export function checkHeadline(game, { story, chances }) {
  const { headline } = story;
  if (!headline) return [];
  const reached = chances.slice(0, -1);
  const peak = Math.max(...reached);
  const later = chances.slice((story.turn ?? 0) + 2);
  const won = game.result === "won";
  const claims = {
    aheadThenLost: peak >= 70 && game.result === "lost",
    winningUntil: peak >= 70 && game.result === "lost",
    winningTwice: peak >= 80 && !won,
    winUntil: peak >= 65 && game.result === "drew",
    doingWellUntil: chances[story.turn] >= 58 && !won,
    levelUntil: chances[story.turn] >= 42 && chances[story.turn] < 58 && game.result === "lost",
    harderFrom: chances[story.turn] < 42 && game.result === "lost",
    comeback: won && Math.min(...reached) <= 20,
    savedDraw: game.result === "drew" && Math.min(...reached) <= 20,
    inControl: won && later.every((chance) => chance >= 58),
    gotTheLead: won,
    doorOpened: won,
    outOfTimeAhead: game.ending === "time" && game.result === "lost" && chances.at(-1) >= 50,
    losingButTheyRanOut: game.ending === "time" && won && chances.at(-1) <= 30,
    theyRanOutFirst: game.ending === "time" && won,
    resignedEven: game.ending === "resignation" && game.result === "lost" && chances.at(-1) >= 40,
    outplayed: game.result === "lost",
    evenDraw: game.result === "drew" && peak < 80,
    betterThroughout: won,
    theyWereBetter: game.result === "lost",
  };
  return claims[headline.kind] ? [] : [`"${headline.kind}" isn't true`];
}

export function checkReason(game, { ply, reason }) {
  const { san } = game.moves[ply];
  const before = new Chess(game.positions[ply]);
  const mover = before.turn();
  const foe = opposite(mover);
  const after = new Chess(game.positions[ply + 1]);
  const played = game.moves[ply];
  const reply = reason.reply && after.moves({ verbose: true }).find((move) => move.san === reason.reply);
  const best = reason.best && before.moves({ verbose: true }).find((move) => move.san === reason.best);
  const takes = (move, piece) => move?.captured === piece;

  const checks = {
    pieceMovedIntoDanger: () =>
      takes(reply, reason.piece) && reply.to === played.uci.slice(2, 4) && reply.piece === reason.by,
    pieceLeft: () => takes(reply, reason.piece) && reply.to === reason.square && reply.piece === reason.by,
    ignoredThreat: () => takes(reply, reason.piece) && reason.threat === reason.reply,
    ignoredMaterialThreat: () => reason.threat === reason.reply && reason.gain.length > 0,
    missesPiece: () => takes(best, reason.piece),
    allowsMate: () => reason.moves > 0 && (reason.moves > 1 || isMate(reason.reply)),
    missesMate: () => reason.moves > 0 && (reason.moves > 1 || isMate(reason.best)),
    fork: () => {
      after.move(reason.reply);
      const attacked = piecesOf(after).filter(
        ({ color, square }) => color === mover && after.attackers(square, foe).includes(reply.to),
      );
      return reason.targets.every((type) => attacked.some((piece) => piece.type === type));
    },
    trapped: () => after.get(reason.square)?.type === reason.piece && after.get(reason.square)?.color === mover,
    promotion: () => reason.replyMoves.some((move) => move.startsWith(reason.square[0]) && move.includes("=")),
    missesPromotion: () => reason.bestMoves.some((move) => move.includes("=")),
    wrongRecapture: () => best.captured && best.piece === reason.betterPiece && played.piece === reason.piece,
    shouldCastle: () => reason.best.startsWith("O-O"),
    losesMaterial: () => reason.gain.length > 0 && worth(reason.gain) > worth(reason.price),
    missesMaterial: () => reason.gain.length > 0 && worth(reason.gain) > worth(reason.price),
  };
  const isLegal = (!reason.reply || reply) && (!reason.best || best);
  const isTrue = isLegal && (checks[reason.kind]?.() ?? true);
  return isTrue ? [] : [`${san}: "${reason.kind}" isn't true`];
}

const worth = (pieces) => pieces.reduce((total, { piece, count }) => total + PIECE_VALUES[piece] * count, 0);

export function checkHook(game, hook) {
  const position = new Chess(game.positions[Math.min(hook.ply, game.moves.length)]);
  const moves = position.moves({ verbose: true });
  const material = settledMaterial(game);
  const checks = {
    missedMate: () => game.moves[hook.ply].mine && moves.some(({ san }) => isMate(san)) && !isMate(hook.played),
    theyMissedMate: () => !game.moves[hook.ply].mine && moves.some(({ san }) => isMate(san)) && !isMate(hook.played),
    missedPiece: () => game.moves[hook.ply].mine && canTake(moves, hook),
    theyMissedPiece: () => !game.moves[hook.ply].mine && canTake(moves, hook),
    lostQueen: () => game.moves[hook.ply].mine && takesNext(game, hook.ply, "q") && game.result !== "won",
    comeback: () => game.result === "won" && material[hook.ply] === -hook.material,
    aheadUntil: () =>
      game.result !== "won" &&
      material.slice(hook.ply + 2).every((balance) => balance < 2) &&
      Math.max(...material) >= hook.material,
    clockRanOutAhead: () => game.ending === "time" && game.result === "lost" && material.at(-1) === hook.material,
    aheadForGood: () => game.result === "won" && material.slice(hook.ply + 1).every((balance) => balance >= 2),
    heldUntil: () => game.result === "lost" && material.slice(hook.ply + 2).every((balance) => balance <= -2),
    longThink: () => Math.round(game.moves[hook.ply].spent) === Math.round(hook.seconds) && game.moves[hook.ply].mine,
    hugeThink: () => hook.seconds / game.initial >= 0.3 && game.moves[hook.ply].mine,
    closeWin: () => game.result === "won" && game.ending === "time",
    closeLoss: () => game.result === "lost" && game.ending === "time",
  };
  return (checks[hook.kind]?.() ?? true) ? [] : [`${game.id}: "${hook.kind}" isn't true`];
}

const takesNext = (game, ply, piece) => game.moves[ply + 1].captured === piece && !game.moves[ply + 1].mine;
const canTake = (moves, { arrow, piece, by }) =>
  moves.some(({ from, to, captured, piece: mover }) => from + to === arrow && captured === piece && mover === by);
