import { Chess } from "chess.js";
import { materialBalance, opposite, passTurn, PIECE_VALUES, piecesOf, toMove, toUci } from "./board.js";
import { winningChance } from "./chances.js";

const REAL_LOSS = 7;
const CLEAR_LOSS = 15;
const SETTLED_PLIES = 4;
const LONGEST_GAIN = 12;
const LONGEST_TRADE = 8;
const LONGEST_FOR_PAWNS = 4;
const LONGEST_SACRIFICE = 11;
const REAL_SACRIFICE = 2;
const MOST_PIECES_NAMED = 2;
const LONGEST_ATTACK = 8;
const LONGEST_MATE = 5;
const LINE_LENGTH = 20;
const BIG_PIECES = "nbrq";

const COMMON_FACTS = ["best", "bestUci", "reply", "replyUci", "bestMoves", "replyMoves", "chanceBefore", "chanceAfter"];

const isMateInSight = ({ mate }) => mate > 0 && mate <= LONGEST_MATE;
const isCheck = (san) => /[+#]/.test(san);

export const isConcrete = (reason) => !reason.soft && reason.kind !== "better" && reason.kind !== "notAMistake";

const MATERIAL_LOSSES = [
  "losesMaterial",
  "ignoredMaterialThreat",
  "fork",
  "trapped",
  "pieceMovedIntoDanger",
  "pieceLeft",
  "ignoredThreat",
  "promotion",
  "allowsSacrifice",
];
const MATERIAL_CHANCES = ["missesMaterial", "missesPiece", "missesPromotion", "missesSacrifice"];
const PROVEN = ["allowsMate", "missesMate", "stalemate"];
const ABOUT_THE_BEST_MOVE = [...MATERIAL_CHANCES, "wrongRecapture", "shouldCastle"];

const familyOf = (kind) => [MATERIAL_LOSSES, MATERIAL_CHANCES].find((kinds) => kinds.includes(kind)) ?? kind;
const keyMoveOf = ({ kind, bestUci, replyUci }) => (ABOUT_THE_BEST_MOVE.includes(kind) ? bestUci : replyUci);

export function agreeOn(quick, careful) {
  if (!isConcrete(careful) || PROVEN.includes(careful.kind)) return careful;
  const isBacked = familyOf(quick.kind) === familyOf(careful.kind) && keyMoveOf(quick) === keyMoveOf(careful);
  if (!isBacked) return { kind: "better", ...Object.fromEntries(COMMON_FACTS.map((fact) => [fact, careful[fact]])) };
  const isExact = !careful.gain || (isSimple(careful) && worthOf(quick) === worthOf(careful));
  return isExact ? careful : { ...careful, gain: null, price: null };
}

export function nameTarget(reason, next) {
  if (reason.kind !== "better") return reason;
  const target = findTarget(next, reason.replyMoves);
  return target ? { ...reason, target } : reason;
}

function findTarget(fen, [reply, answer, later]) {
  if (!answer || isCheck(reply)) return null;
  const chess = new Chess(fen);
  const mover = chess.turn();
  const { from, to } = chess.move(reply);
  const isHit = (square) => chess.attackers(square, mover).includes(to);
  const attacked = piecesOf(chess)
    .filter(({ color, type, square }) => color !== mover && BIG_PIECES.includes(type) && isHit(square))
    .filter(({ square }) => !new Chess(fen).attackers(square, mover).includes(from));
  const moved = chess.move(answer);
  const taken = later && chess.move(later);
  const isHandled = ({ square }) =>
    (moved.from === square && moved.to !== to) || (taken?.to === square && taken.from === to);
  return attacked.find(isHandled)?.type ?? null;
}

const worthOf = ({ gain = [], price = [] }) => sumUp(gain) - sumUp(price);
const sumUp = (pieces) => pieces.reduce((total, { piece, count }) => total + PIECE_VALUES[piece] * count, 0);
const isSimple = ({ gain, price }) => gain.length + price.length <= MOST_PIECES_NAMED;

const findFirst = (finders, context) => finders.reduce((found, find) => found ?? find(context), null);

export function explainMove(question) {
  const context = readMove(question);
  return tellReason(context, findFirst(REASONS, context) ?? { kind: "better" });
}

export function explainMissedWin(question) {
  const context = readMove(question);
  if (!MATERIAL_LOSSES.includes(findFirst(REASONS, context)?.kind)) return null;
  const reason = findFirst(MISSED_WINS, context);
  return reason && tellReason(context, reason);
}

function readMove({ fen, san, before, after, threat = null }) {
  const chess = new Chess(fen);
  const mover = chess.turn();
  const played = chess.move(san);
  const position = chess.fen();
  const lossesLine = followLine(position, after.pv, mover);
  const bestLine = followLine(fen, before.pv, mover);
  return {
    fen,
    position,
    mover,
    foe: opposite(mover),
    played,
    before,
    after,
    threat,
    lossesLine,
    bestLine,
    reply: lossesLine.moves[0],
    best: bestLine.moves[0],
    chanceBefore: winningChance(before),
    chanceAfter: 100 - winningChance(after),
    ...compareMaterial(played, lossesLine, bestLine),
  };
}

function tellReason({ best, reply, bestLine, lossesLine, chanceBefore, chanceAfter }, reason) {
  return {
    ...reason,
    isDiscovery: opensAttack(ABOUT_THE_BEST_MOVE.includes(reason.kind) ? bestLine : lossesLine),
    best: best?.san ?? null,
    bestUci: best ? toUci(best) : null,
    reply: reply?.san ?? null,
    replyUci: reply ? toUci(reply) : null,
    bestMoves: bestLine.moves.map(({ san: move }) => move),
    replyMoves: lossesLine.moves.map(({ san: move }) => move),
    chanceBefore,
    chanceAfter,
  };
}

function opensAttack({ moves, positions, settledAt }) {
  const [first] = moves;
  if (!first) return false;
  const [before, after] = positions.map((fen) => new Chess(fen));
  const foe = opposite(first.color);
  const stoodThere = (square) => before.get(square)?.color === first.color && square !== first.to;
  const isOpened = (from, to) =>
    stoodThere(from) &&
    after.attackers(to, first.color).includes(from) &&
    !before.attackers(to, first.color).includes(from);
  const [king] = after.findPiece({ type: "k", color: foe });
  const isDiscoveredCheck = after.attackers(king, first.color).some((from) => isOpened(from, king));
  const takesWhatItOpened = ({ color, captured, from, to }) => {
    const target = after.get(to);
    const isSamePiece = target?.color === foe && target.type === captured;
    return color === first.color && BIG_PIECES.includes(captured) && isSamePiece && isOpened(from, to);
  };
  return isDiscoveredCheck || moves.slice(1, settledAt ?? LONGEST_TRADE).some(takesWhatItOpened);
}

function followLine(fen, pv, colour) {
  const chess = new Chess(fen);
  const start = materialBalance(fen, colour);
  const moves = [];
  const gains = [0];
  const positions = [fen];
  for (const uci of pv.slice(0, LINE_LENGTH)) {
    try {
      moves.push(chess.move(toMove(uci)));
    } catch {
      break;
    }
    positions.push(chess.fen());
    gains.push(materialBalance(positions.at(-1), colour) - start);
  }
  const settledAt = findSettledPly(gains, moves);
  return { moves, positions, gains, settledAt, gain: settledAt === null ? null : gains[settledAt] };
}

function findSettledPly(gains, moves) {
  for (let ply = 1; ply <= LONGEST_GAIN && ply < gains.length; ply++) {
    const next = gains.slice(ply, ply + SETTLED_PLIES);
    const isEndOfLine = ply === gains.length - 1 && ply >= SETTLED_PLIES && !moves[ply - 1].captured;
    if ((next.length >= SETTLED_PLIES - 1 || isEndOfLine) && next.every((gain) => gain === next[0])) return ply;
  }
  return null;
}

function compareMaterial({ captured }, lossesLine, bestLine) {
  const taken = captured ? PIECE_VALUES[captured] : 0;
  const net = lossesLine.gain === null ? null : lossesLine.gain + taken;
  const missed = bestLine.gain;
  return { taken, net, missed, swing: net === null || missed === null ? null : missed - net };
}

const MISSED_WINS = [findMissedSacrifice, findMissedPiece, findMissedPromotion, findMissedMaterial];
const REASONS = [
  ({ best, played }) => (best && toUci(best) === toUci(played) ? { kind: "notAMistake" } : null),
  ({ chanceBefore, chanceAfter, after }) =>
    chanceBefore - chanceAfter < REAL_LOSS && !after.isDraw ? { kind: "notAMistake" } : null,
  ({ after }) => (after.isDraw ? { kind: "stalemate" } : null),
  ({ after }) => (isMateInSight(after) ? { kind: "allowsMate", moves: after.mate } : null),
  ({ before, after }) =>
    isMateInSight(before) && !(after.mate < 0) ? { kind: "missesMate", moves: before.mate } : null,
  findPerpetualCheck,
  findPieceLeft,
  findFork,
  findPromotion,
  findTrappedPiece,
  findAllowedSacrifice,
  findMaterialLoss,
  ...MISSED_WINS,
  findMissedCapture,
  findWrongRecapture,
  findKingAttack,
  findCastling,
  findGainOfTime,
  findBetterDefence,
  findLostAdvantage,
  findLongMate,
];

function findLongMate({ before, after }) {
  if (after.mate > 0) return { kind: "allowsMate", moves: after.mate };
  return before.mate > 0 && !(after.mate < 0) ? { kind: "missesMate", moves: before.mate } : null;
}

function findPerpetualCheck({ chanceBefore, after, lossesLine, foe }) {
  const isLevel = after.mate === null && Math.abs(after.cp) <= 25;
  const checks = lossesLine.moves.filter(({ color }) => color === foe).slice(0, 5);
  return chanceBefore >= 65 && isLevel && checks.filter(({ san }) => isCheck(san)).length >= 3
    ? { kind: "perpetualCheck" }
    : null;
}

function findThreat({ fen, mover, threat, after }) {
  if (!threat?.pv?.length || threat.pv[0] !== after.pv[0]) return null;
  const line = followLine(passTurn(fen), threat.pv, mover);
  const isReal = threat.mate > 0 || (line.gain !== null && line.gain <= -1);
  return line.moves[0] && isReal ? line : null;
}

function findPieceLeft(context) {
  const { reply, played, net, swing, fen, foe } = context;
  if (!reply?.captured || !BIG_PIECES.includes(reply.captured) || net === null || net > -2 || swing < 2) return null;
  if (isEvenTrade(context)) return null;
  const details = { piece: reply.captured, square: reply.to, by: reply.piece };
  if (reply.to === played.to) return { kind: "pieceMovedIntoDanger", ...details };
  const wasAttacked = new Chess(fen).attackers(reply.to, foe).includes(reply.from);
  if (findThreat(context) && wasAttacked) return { kind: "ignoredThreat", threat: reply.san, piece: reply.captured };
  return { kind: "pieceLeft", ...details };
}

function isEvenTrade({ played, reply, lossesLine }) {
  return [played, lossesLine.moves[1]].some(
    (yours) => yours?.to === reply.to && PIECE_VALUES[yours.captured] >= PIECE_VALUES[reply.captured],
  );
}

const losesSomething = ({ reply, net, swing }) => reply && net !== null && net <= -1 && swing !== null && swing >= 1;

function findFork(context) {
  const { position, reply, mover, foe } = context;
  if (!losesSomething(context)) return null;
  const chess = new Chess(position);
  chess.move(reply.san);
  if (canBeTakenBack(chess, reply, mover, foe)) return null;
  const targets = piecesOf(chess)
    .filter(({ color, square }) => color === mover && chess.attackers(square, foe).includes(reply.to))
    .filter(({ type, square }) => isWorthAttacking(chess, { type, square, by: reply.piece, mover }))
    .toSorted((a, b) => rankOf(b.type) - rankOf(a.type));
  return targets.length >= 2 ? { kind: "fork", targets: targets.slice(0, 2).map(({ type }) => type) } : null;
}

function canBeTakenBack(chess, { to, piece }, mover, foe) {
  const takers = chess.moves({ verbose: true }).filter((move) => move.to === to);
  const isDefended = chess.attackers(to, foe).length > 0;
  return takers.some(
    (move) => move.color === mover && (!isDefended || PIECE_VALUES[move.piece] <= PIECE_VALUES[piece]),
  );
}

function canBeWon(chess, square, mover, foe) {
  const attackers = chess.attackers(square, foe).map((from) => chess.get(from).type);
  const worth = PIECE_VALUES[chess.get(square).type];
  const isDefended = chess.isAttacked(square, mover);
  return attackers.some((type) => !isDefended || (type !== "k" && PIECE_VALUES[type] < worth));
}

const rankOf = (type) => (type === "k" ? 99 : PIECE_VALUES[type]);
const isWorthAttacking = (chess, { type, square, by, mover }) =>
  type === "k" ||
  PIECE_VALUES[type] > PIECE_VALUES[by] ||
  (BIG_PIECES.includes(type) && !chess.isAttacked(square, mover));

function findPromotion(context) {
  const { lossesLine, bestLine, foe } = context;
  if (!losesSomething(context)) return null;
  const promotes = (move) => move.promotion && move.color === foe;
  const index = lossesLine.moves.slice(0, lossesLine.settledAt).findIndex(promotes);
  const isTakenBack = index >= 0 && lossesLine.moves[index + 1]?.to === lossesLine.moves[index].to;
  return index < 0 || isTakenBack || bestLine.moves.some(promotes)
    ? null
    : { kind: "promotion", square: lossesLine.moves[index].to, within: index + 1 };
}

function findTrappedPiece(context) {
  const { position, reply, lossesLine, mover, foe } = context;
  if (!losesSomething(context) || reply.captured || isCheck(reply.san)) return null;
  const chess = new Chess(position);
  chess.move(reply.san);
  const capture = lossesLine.moves.slice(1, 5).find(({ color, captured, to }) => {
    return color === foe && captured && BIG_PIECES.includes(captured) && chess.get(to)?.color === mover;
  });
  if (!capture || !canBeWon(chess, capture.to, mover, foe)) return null;
  const { type } = chess.get(capture.to);
  const hasEscape = chess.moves({ square: capture.to, verbose: true }).some((move) => {
    const next = new Chess(chess.fen());
    next.move(move);
    return !next.isAttacked(move.to, foe) || (move.captured && PIECE_VALUES[move.captured] >= PIECE_VALUES[type]);
  });
  return hasEscape ? null : { kind: "trapped", piece: type, square: capture.to };
}

function followSacrifice({ moves, gains }, sign) {
  const [offer, capture] = moves;
  const won = gains.map((gain) => gain * sign);
  if (!offer || capture?.to !== offer.to || !capture.captured || won[2] > -REAL_SACRIFICE) return null;
  const index = moves.findIndex(({ color, captured }, i) => {
    const isBigger = captured && PIECE_VALUES[captured] > PIECE_VALUES[offer.piece];
    const later = won.slice(i + 1);
    const isRegained = (gain, ply) => Math.max(gain, later[ply + 1] ?? gain) >= REAL_SACRIFICE;
    const isKept = later.length >= SETTLED_PLIES && later.every(isRegained);
    return i > 1 && i < LONGEST_SACRIFICE && color === offer.color && isBigger && isKept;
  });
  return index < 0 ? null : { given: offer.piece, piece: moves[index].captured, within: index + 1 };
}

function findAllowedSacrifice({ lossesLine }) {
  const sacrifice = followSacrifice(lossesLine, -1);
  return sacrifice && { kind: "allowsSacrifice", ...sacrifice };
}

function findMissedSacrifice({ bestLine }) {
  const sacrifice = followSacrifice(bestLine, 1);
  return sacrifice && { kind: "missesSacrifice", ...sacrifice };
}

function findMaterialLoss(context) {
  const { played, lossesLine, mover, reply } = context;
  if (!losesSomething(context) || lossesLine.settledAt > LONGEST_TRADE) return null;
  const { lost, won } = tally(lossesLine, mover, [played]);
  if (lost.length === 0 || isSlowPawn(lost, lossesLine)) return null;
  const threatened = findThreat(context);
  return threatened && isSameLoss(tally(threatened, mover).lost, lost)
    ? { kind: "ignoredMaterialThreat", threat: reply.san, gain: lost, price: won }
    : { kind: "losesMaterial", gain: lost, price: won, within: lossesLine.settledAt };
}

const isSameLoss = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const isSlowPawn = (gain, { settledAt }) => settledAt > LONGEST_FOR_PAWNS && gain.every(({ piece }) => piece === "p");

function tally({ moves, settledAt }, colour, before = []) {
  const won = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const lost = { ...won };
  for (const { color, captured, promotion } of withoutEvenTrades([...before, ...moves.slice(0, settledAt)])) {
    const side = color === colour ? won : lost;
    if (promotion) side[promotion]++;
    if (captured) side[captured]++;
  }
  const cancel = (mine, theirs) => {
    const shared = Math.min(won[mine], lost[theirs]);
    won[mine] -= shared;
    lost[theirs] -= shared;
  };
  Object.keys(won).forEach((piece) => cancel(piece, piece));
  cancel("b", "n");
  cancel("n", "b");
  return { won: listPieces(won), lost: listPieces(lost) };
}

const withoutEvenTrades = (moves) =>
  moves.reduceRight((kept, move, index) => {
    const isPaidBack = kept.length > 0 && kept[0] === moves[index + 1] && isOneForOne(move, kept[0]);
    return isPaidBack ? kept.slice(1) : [move, ...kept];
  }, []);

const isOneForOne = (first, second) =>
  Boolean(first.captured && second.captured) &&
  first.to === second.to &&
  PIECE_VALUES[first.captured] === PIECE_VALUES[second.captured] &&
  !first.promotion &&
  !second.promotion;

const listPieces = (counts) =>
  Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([piece, count]) => ({ piece, count }));

const isWorthAsMuch = (one, other) => PIECE_VALUES[one] >= PIECE_VALUES[other];

function findMissedPiece({ best, bestLine, played, mover, net, missed, swing }) {
  const isPiece = best?.captured && BIG_PIECES.includes(best.captured);
  const keptAsMuch = net >= 0 && isWorthAsMuch(played.captured, best?.captured);
  const tookAsMuch = played.captured && (played.to === best?.to || keptAsMuch);
  if (!isPiece || missed < 2 || swing < 2 || tookAsMuch) return null;
  const { won, lost } = tally(bestLine, mover);
  const isCheap = worthOf({ gain: lost }) * 2 < PIECE_VALUES[best.captured];
  const isKept = won.some(({ piece }) => piece === best.captured);
  return isKept && isCheap ? { kind: "missesPiece", piece: best.captured } : null;
}

function findMissedCapture({ best, bestLine, played, missed, chanceBefore, chanceAfter }) {
  const takesPiece = best?.captured && BIG_PIECES.includes(best.captured) && played.to !== best.to;
  const isWorthIt = missed === null && chanceBefore - chanceAfter >= CLEAR_LOSS;
  const isKept = takesPiece && Math.min(...bestLine.gains.slice(-2)) >= PIECE_VALUES[best.captured];
  return isKept && isWorthIt ? { kind: "missesPiece", piece: best.captured } : null;
}

const missesSomething = ({ missed, swing, taken }) => missed !== null && missed >= 1 && swing >= 1 && taken < missed;

function findMissedPromotion(context) {
  const { bestLine, mover } = context;
  if (!missesSomething(context)) return null;
  const index = bestLine.moves.slice(0, bestLine.settledAt).findIndex((move) => move.promotion && move.color === mover);
  return index < 0 ? null : { kind: "missesPromotion", square: bestLine.moves[index].to, within: index + 1 };
}

function findMissedMaterial(context) {
  const { bestLine, mover } = context;
  if (!missesSomething(context) || bestLine.settledAt > LONGEST_TRADE) return null;
  const { won, lost } = tally(bestLine, mover);
  return won.length && !isSlowPawn(won, bestLine)
    ? { kind: "missesMaterial", gain: won, price: lost, within: bestLine.settledAt }
    : null;
}

function findWrongRecapture({ played, best }) {
  const takesTheSame = played.captured && best?.captured && played.to === best.to;
  return takesTheSame && played.piece !== best.piece
    ? { kind: "wrongRecapture", piece: played.piece, betterPiece: best.piece }
    : null;
}

function findKingAttack({ lossesLine: { moves, positions }, foe }) {
  const checks = moves.slice(0, LONGEST_ATTACK).filter(({ color, san }) => color === foe && isCheck(san));
  const end = positions.at(LONGEST_ATTACK) ?? positions.at(-1);
  const isTradedOff = hasQueen(positions[0], foe) && !hasQueen(end, foe);
  return checks.length >= 3 && !isTradedOff ? { kind: "kingAttack" } : null;
}

const hasQueen = (fen, colour) => new Chess(fen).findPiece({ type: "q", color: colour }).length > 0;

const castles = (move) => Boolean(move?.san.startsWith("O-O"));

function findCastling({ best, played }) {
  return castles(best) && !castles(played) ? { kind: "shouldCastle" } : null;
}

function findGainOfTime({ fen, best, bestLine, mover, foe }) {
  if (!best || best.captured || !bestLine.moves[1]) return null;
  const chess = new Chess(fen);
  chess.move(best.san);
  const [, answer] = bestLine.moves;
  const takesIt = (square) => answer.from === square && answer.to === best.to;
  const [target] = piecesOf(chess)
    .filter(({ color, type, square }) => color === foe && BIG_PIECES.includes(type) && !takesIt(square))
    .filter(({ square }) => chess.attackers(square, mover).includes(best.to))
    .filter(({ type, square }) => PIECE_VALUES[type] > PIECE_VALUES[best.piece] || !chess.isAttacked(square, foe))
    .toSorted((a, b) => PIECE_VALUES[b.type] - PIECE_VALUES[a.type]);
  return target ? { kind: "gainsTime", soft: true, piece: target.type } : null;
}

function findBetterDefence({ fen, mover, threat, reply, best, bestLine }) {
  if (!threat?.pv?.length || !best) return null;
  const line = followLine(passTurn(fen), threat.pv, mover);
  const isSerious = line.gain !== null && line.gain <= -3;
  const [first] = line.moves;
  const isAnswered = reply?.san !== first?.san;
  return first && isSerious && !isAnswered && bestLine.moves[1]?.san !== first.san
    ? { kind: "betterDefence", soft: true, threat: first.san }
    : null;
}

function findLostAdvantage({ chanceBefore, chanceAfter }) {
  return chanceBefore >= 70 && chanceAfter >= 40 && chanceAfter <= 60 ? { kind: "lostAdvantage", soft: true } : null;
}
