import { Chess } from "chess.js";
import { opposite, PIECE_VALUES, piecesOf } from "../../src/board.js";
import { isMine, settledMaterial } from "../../src/game.js";

const isMate = (san) => san.endsWith("#");

function timesWinning(chances) {
  let isWinning = false;
  return chances.filter((chance) => {
    const isStart = !isWinning && chance >= 80;
    isWinning = isStart || (isWinning && chance >= 60);
    return isStart;
  }).length;
}

const plyOfTheirs = ({ colour }, number) => 2 * (number - 1) + (colour === "w" ? 1 : 0);

export function checkHeadline(game, { story, chances }) {
  const { headline } = story;
  if (!headline) return [];
  const turn = story.best && headline.number ? plyOfTheirs(game, headline.number) : story.turn;
  const reached = chances.slice(0, -1);
  const [peak, low, end] = [Math.max(...reached), Math.min(...reached), chances.at(-1)];
  const [before, after] = [chances[turn], chances[turn + 1]];
  const untilTurn = chances.slice(0, turn + 1);
  const later = chances.slice(turn + 2);
  const isWon = game.result === "won";
  const isLost = game.result === "lost";
  const isDrawn = game.result === "drew";
  const isOnTime = game.ending === "time";
  const isUnexplained = ["other", "unknown"].includes(game.ending);
  const isOutForGood = turn === null || chances.slice(turn + 1).every((chance) => chance > 20);
  const claims = {
    aheadThenLost:
      isLost && story.isFinal && before >= 70 && untilTurn.filter((chance) => chance >= 70).length >= headline.moves,
    aheadThenLevel: isLost && before >= 70 && after >= 40 && later.some((chance) => chance >= 40),
    winningUntil: isLost && before >= 70 && after < before && chances[turn - 2] >= 60 && chances[turn - 4] >= 60,
    winningTwice: !isWon && timesWinning(chances) > 1,
    winUntil: isDrawn && before >= 58 && after < before && chances[turn - 2] >= 60,
    doingWellUntil: !isWon && before >= 58 && after < before,
    levelUntil: isLost && untilTurn.every((chance) => chance > 30 && chance < 70),
    decidedOn: isLost && before >= 42 && after < before,
    harderFrom: isLost && before < 42 && after < before,
    comeback: isWon && low <= 20 && end > 30 && isOutForGood,
    savedDraw: isDrawn && low <= 20 && isOutForGood,
    inControl: isWon && later.every((chance) => chance >= 58),
    gotTheLead: isWon && after >= 60,
    doorOpened: isWon && after > before,
    outOfTimeAhead: isOnTime && isLost && end >= 65,
    outOfTimeLevel: isOnTime && isLost && end >= 50 && end < 65,
    losingButTheyRanOut: isOnTime && isWon && end <= 30,
    theyRanOutFirst: isOnTime && isWon && end > 30,
    theyGaveUp: isWon && game.ending === "resignation" && end <= 30,
    theyResignedEven: isWon && game.ending === "resignation" && end > 30 && end < 65,
    resignedEven: isLost && game.ending === "resignation" && end >= 40 && end < 65,
    resignedAhead: isLost && game.ending === "resignation" && end >= 65,
    wonBehind: isWon && isUnexplained && end <= 30,
    wonLevel: isWon && isUnexplained && end > 30 && end < 65,
    lostAhead: isLost && isUnexplained && end >= 65,
    lostLevel: isLost && isUnexplained && end >= 40 && end < 65,
    outplayed: isLost && chances.slice(1).every((chance, ply) => !isMine(game, ply) || chances[ply] - chance < 15),
    evenDraw: isDrawn && peak <= 60 && low >= 40,
    closeDraw: isDrawn && peak <= 70 && low >= 30,
    chanceCame:
      !isWon && before >= 58 && after < before && Math.min(chances[turn - 2] ?? 0, chances[turn - 4] ?? 0) < 60,
    drawEitherWay: isDrawn && peak > 70 && low < 30,
    drawYouWereBetter: isDrawn && peak > 70 && low >= 30,
    drawTheyWereBetter: isDrawn && peak <= 70 && low < 30,
    winningDraw: isDrawn && end >= 65,
    betterThroughout: isWon && Math.min(...chances) >= 48,
    pulledAhead: isWon && end >= 65,
  };
  const isFinalTrue = !story.isFinal || (isLost && later.slice(0, -1).every((chance) => chance < 40));
  return [
    ...(claims[headline.kind] ? [] : [`"${headline.kind}" isn't true`]),
    ...(isFinalTrue ? [] : ["the turning move didn't decide the game"]),
  ];
}

export function checkBest(game, { story, chances, moments }) {
  const { best, turn } = story;
  if (!best) return [];
  const { reason } = moments.find((moment) => moment.isTurn);
  const claims = {
    "the game was won": game.result === "won",
    "it answered the opponent's mistake": !isMine(game, best.ply) && turn === best.ply,
    "the opponent's move was a mistake": chances[best.ply + 1] - chances[best.ply] >= 10,
    "every other move was worse": chances[best.ply + 1] - best.other >= 10,
    "it kept what it won": chances[best.ply + 1] - chances[best.ply + 2] < 5,
    "it's the move that the reason is about": reason.replyUci === game.moves[best.ply + 1].uci,
  };
  return Object.keys(claims).filter((claim) => !claims[claim]);
}

const UNPROVEN = [
  "betterDefence",
  "gainsTime",
  "kingAttack",
  "lostAdvantage",
  "notAMistake",
  "perpetualCheck",
  "stalemate",
];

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

  const isAttackedBy = ({ to }, type) => {
    const replied = new Chess(reply.after);
    return piecesOf(replied).some(
      (piece) => piece.color === mover && piece.type === type && replied.attackers(piece.square, foe).includes(to),
    );
  };

  const checks = {
    better: () => !reason.target || isAttackedBy(reply, reason.target),
    pieceMovedIntoDanger: () =>
      takes(reply, reason.piece) && reply.to === played.uci.slice(2, 4) && reply.piece === reason.by,
    pieceLeft: () => takes(reply, reason.piece) && reply.to === reason.square && reply.piece === reason.by,
    ignoredThreat: () => takes(reply, reason.piece) && reason.threat === reason.reply,
    ignoredMaterialThreat: () => reason.threat === reason.reply && isGain(reason),
    missesPiece: () => takes(best, reason.piece) && isAhead(game.positions[ply], reason),
    allowsMate: () => reason.moves > 0 && (reason.moves > 1 || isMate(reason.reply)),
    missesMate: () => reason.moves > 0 && (reason.moves > 1 || isMate(reason.best)),
    fork: () => reason.targets.every((type) => isAttackedBy(reply, type)),
    trapped: () => after.get(reason.square)?.type === reason.piece && after.get(reason.square)?.color === mover,
    promotion: () => reason.replyMoves.some((move) => move.includes(`${reason.square}=`)),
    missesPromotion: () => reason.bestMoves.some((move) => move.includes("=")),
    wrongRecapture: () => best.captured && best.piece === reason.betterPiece && played.piece === reason.piece,
    shouldCastle: () => reason.best.startsWith("O-O"),
    losesMaterial: () => isGain(reason),
    missesMaterial: () => isGain(reason),
    missesSacrifice: () => isSacrifice(game.positions[ply], reason.bestMoves, reason),
    allowsSacrifice: () => isSacrifice(game.positions[ply + 1], reason.replyMoves, reason),
  };
  const isLegal = (!reason.reply || reply) && (!reason.best || best);
  const isAboutBest = reason.kind.startsWith("misses");
  const line = isAboutBest ? reason.bestMoves : reason.replyMoves;
  const isDiscoveryTrue = !reason.isDiscovery || isDiscovery(game.positions[isAboutBest ? ply : ply + 1], line);
  const isTrue = isLegal && isDiscoveryTrue && (checks[reason.kind]?.() ?? UNPROVEN.includes(reason.kind));
  return isTrue ? [] : [`${san}: "${reason.kind}" isn't true`];
}

function isAhead(fen, { bestMoves, piece }) {
  const chess = new Chess(fen);
  const mover = chess.turn();
  const count = (type, colour) =>
    piecesOf(chess).filter((found) => found.type === type && found.color === colour).length;
  const balance = () => count(piece, mover) - count(piece, opposite(mover));
  const before = balance();
  const quietAt = bestMoves.findIndex((san, i) => i > 0 && !san.includes("x"));
  for (const san of bestMoves.slice(0, quietAt < 0 ? undefined : quietAt)) chess.move(san);
  return balance() > before;
}

function isSacrifice(fen, line, { given, piece, within }) {
  const chess = new Chess(fen);
  const [offer, capture, ...later] = line.slice(0, within).map((san) => chess.move(san));
  return offer.piece === given && capture.captured === given && later.at(-1).captured === piece;
}

function isDiscovery(fen, [first, ...later]) {
  const chess = new Chess(fen);
  const canReach = new Set(chess.moves({ verbose: true }).map(({ from, to }) => from + to));
  const stoodThere = new Set(piecesOf(chess).map(({ square }) => square));
  const opening = chess.move(first);
  const checkers = chess.isCheck() ? chess.attackers(kingOf(chess), opening.color) : [];
  return (
    checkers.some((square) => square !== opening.to && stoodThere.has(square)) ||
    later
      .map((san) => chess.move(san))
      .some(
        ({ color, captured, from, to }) =>
          color === opening.color &&
          captured &&
          from !== opening.to &&
          stoodThere.has(from) &&
          !canReach.has(from + to),
      )
  );
}

const kingOf = (chess) => chess.findPiece({ type: "k", color: chess.turn() })[0];

const isGain = ({ gain, price }) => gain === null || (gain.length > 0 && worth(gain) > worth(price));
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
    clockRanOutAhead: () => game.ending === "time" && game.result === "lost" && material.at(-1) === hook.material,
    longThink: () => Math.round(game.moves[hook.ply].spent) === Math.round(hook.seconds) && game.moves[hook.ply].mine,
    hugeThink: () => hook.seconds / game.initial >= 0.3 && game.moves[hook.ply].mine,
    closeWin: () => game.result === "won" && game.ending === "time",
    closeLoss: () => game.result === "lost" && game.ending === "time",
  };
  return (checks[hook.kind]?.() ?? true) ? [] : [`${game.id}: "${hook.kind}" isn't true`];
}

const canTake = (moves, { arrow, piece, by }) =>
  moves.some(({ from, to, captured, piece: mover }) => from + to === arrow && captured === piece && mover === by);
