import { moveNumber } from "./board.js";
import { isMine, lastClock, SHORTEST_GAME } from "./game.js";

const BIG_SWING = 15;
const AHEAD = 65;
const WINNING = 80;
const LOSING = 20;
const CONTROL = 58;
const CLEARLY_AHEAD = 70;
const CLEARLY_BEHIND = 30;
const EVEN = { low: 42, high: 58 };
const NEVER_WORSE = 48;
const LEVEL = { low: 40, high: 60 };
const YOUR_MOVES_BEFORE = [2, 4];
const UNEXPLAINED_GAP = 25;
const CLOSE_CALL = 15;
const NEARLY_BIG = 10;
const MOST_RIVALS = 1;
const NO_TIME_SECONDS = 2;

const UNEXPLAINED = ["other", "unknown"];

export const LEVELS = { plain: "plain", middle: "middle", strong: "strong" };
const MOMENTS = {
  plain: { swing: 18, most: 2 },
  middle: { swing: 11, most: 5 },
  strong: { swing: 8, most: 6 },
};

export function levelOf(rating) {
  if (rating !== null && rating < 1000) return LEVELS.plain;
  return rating !== null && rating >= 1800 ? LEVELS.strong : LEVELS.middle;
}

export function findSwings(chances) {
  return chances.slice(1).map((after, ply) => ({ ply, before: chances[ply], after, change: after - chances[ply] }));
}

export function tellStory(game, chances) {
  const { moves, result } = game;
  if (moves.length < SHORTEST_GAME) return { kind: "tooShort", turn: null };

  const swings = findSwings(chances);
  const yours = swings.filter(({ ply, change }) => isMine(game, ply) && change <= -BIG_SWING);
  const theirs = swings.filter(({ ply, change }) => !isMine(game, ply) && change >= BIG_SWING);
  const reached = chances.slice(0, -1);
  const facts = {
    yours,
    theirs,
    chances,
    peak: Math.max(...reached),
    low: Math.min(...reached),
    end: chances.at(-1),
    decisive: findDecisive(result, yours, theirs),
    missed: yours.filter(({ ply, after }) =>
      theirs.some((gift) => gift.ply === ply - 1 && gift.after >= AHEAD && after < gift.after - BIG_SWING),
    ),
  };
  const kind = findKind(game, facts);
  const turn = findTurn(kind, facts);
  return {
    kind,
    turn: turn?.ply ?? null,
    isFinal: turn !== undefined && isFinal(turn, result, chances),
    headline: findHeadline(kind, turn, game, chances, facts),
  };
}

const isFinal = ({ ply }, result, chances) =>
  result === "lost" && chances.slice(ply + 2, -1).every((chance) => chance < LEVEL.low);

function findDecisive(result, yours, theirs) {
  if (result === "lost") return yours.findLast(({ before, after }) => before >= 40 && after < 40);
  if (result === "won") return theirs.findLast(({ before, after }) => before <= 60 && after > 60);
  return (
    yours.findLast(({ before, after }) => before >= 70 && after < 70) ??
    theirs.findLast(({ before, after }) => before <= 30 && after > 30)
  );
}

function findKind(game, { yours, peak, low, end, decisive, missed }) {
  const { result, ending, moves } = game;
  if (result === "lost") {
    if (ending === "time" && end >= 50) return "outOfTimeAhead";
    if (ending === "resignation" && end >= 40) return hadNoTime(game) ? "resignedNoTime" : "resignedEven";
    if (UNEXPLAINED.includes(ending) && end >= LEVEL.low) return "lostUnexplained";
    if (peak >= WINNING) return "thrownAway";
    if (missed.length) return "missedChance";
    if (!decisive && !yours.length) return "outplayed";
    return moves.length <= 40 ? "lostEarly" : "lostInOneMove";
  }
  if (result === "won") {
    if (ending === "time" && end < AHEAD) return "savedByClock";
    if (low <= LOSING) return "comeback";
    if (!decisive) return "steadyWin";
    return yours.length ? "wonByTheirMistake" : "punishedMistake";
  }
  if (peak >= WINNING) return "winNotTaken";
  return low <= LOSING ? "savedDraw" : "evenDraw";
}

function hadNoTime(game) {
  const left = lastClock(game, true);
  return left !== null && left <= NO_TIME_SECONDS;
}

const biggest = (swings) =>
  swings.length ? swings.reduce((a, b) => (Math.abs(b.change) > Math.abs(a.change) ? b : a)) : undefined;

function findTurn(kind, { yours, theirs, decisive, missed, chances, end }) {
  if (kind === "winNotTaken" && end >= WINNING) return undefined;
  switch (kind) {
    case "thrownAway":
    case "winNotTaken": {
      const wins = yours.filter(({ before }) => before >= AHEAD);
      const forGood = wins.filter(({ ply }) => chances.slice(ply + 2).every((chance) => chance < WINNING));
      return biggest(forGood) ?? biggest(wins) ?? decisive ?? biggest(yours);
    }
    case "comeback":
    case "savedDraw": {
      const forGood = theirs.filter(({ ply }) => chances.slice(ply + 1).every((chance) => chance > LOSING));
      return biggest(forGood.filter(({ before }) => before <= 50)) ?? biggest(forGood);
    }
    case "missedChance":
      return decisive ?? biggest(missed);
    case "evenDraw":
    case "outOfTimeAhead":
    case "savedByClock":
    case "resignedEven":
    case "resignedNoTime":
    case "lostUnexplained":
    case "outplayed":
      return undefined;
    case "lostEarly":
    case "lostInOneMove":
      return decisive ?? biggest(yours);
    default:
      return decisive ?? biggest(theirs);
  }
}

function findHeadline(kind, turn, game, chances, { low, peak, end }) {
  const number = turn && moveNumber(turn.ply);
  switch (kind) {
    case "outOfTimeAhead":
      return { kind: end >= AHEAD ? "outOfTimeAhead" : "outOfTimeLevel" };
    case "savedByClock":
      return { kind: end <= CLEARLY_BEHIND ? "losingButTheyRanOut" : "theyRanOutFirst" };
    case "resignedEven":
    case "resignedNoTime":
      return { kind: end >= AHEAD ? "resignedAhead" : "resignedEven" };
    case "lostUnexplained":
      return { kind: end >= AHEAD ? "lostAhead" : "lostLevel" };
    case "outplayed":
      return { kind: "outplayed" };
    case "evenDraw":
      return { kind: findDrawHeadline(peak, low) };
    case "savedDraw":
      return { kind: "savedDraw", low };
  }
  if (game.result === "won" && game.ending === "resignation" && end < AHEAD) {
    return { kind: end <= CLEARLY_BEHIND ? "theyGaveUp" : "theyResignedEven" };
  }
  if (game.result === "won" && UNEXPLAINED.includes(game.ending) && end < AHEAD) {
    return { kind: end <= CLEARLY_BEHIND ? "wonBehind" : "wonLevel" };
  }
  if (kind === "comeback") return { kind: "comeback", low };
  if (!turn) return { kind: findHeadlineWithoutTurn(game, chances, { peak, low, end }) };
  if (game.result === "won") return headlineOfWin(turn, number, chances);
  return headlineOfLoss(turn, number, game, chances, { peak, low });
}

function findDrawHeadline(peak, low) {
  if (peak > CLEARLY_AHEAD && low < CLEARLY_BEHIND) return "drawEitherWay";
  if (peak > CLEARLY_AHEAD) return "drawYouWereBetter";
  if (low < CLEARLY_BEHIND) return "drawTheyWereBetter";
  return peak <= LEVEL.high && low >= LEVEL.low ? "evenDraw" : "closeDraw";
}

function findHeadlineWithoutTurn({ result, ending }, chances, { peak, low, end }) {
  if (result === "drew") return end >= AHEAD ? "winningDraw" : findDrawHeadline(peak, low);
  if (result === "lost") return "outplayed";
  if (ending === "time" && end < AHEAD) return "theyRanOutFirst";
  return chances.every((chance) => chance >= NEVER_WORSE) ? "betterThroughout" : "pulledAhead";
}

function headlineOfWin(turn, number, chances) {
  const later = chances.slice(turn.ply + 2);
  if (later.every((chance) => chance >= CONTROL)) return { kind: "inControl", number };
  return { kind: turn.after >= 60 ? "gotTheLead" : "doorOpened", number };
}

function headlineOfLoss(turn, number, game, chances, { peak, low }) {
  if (countWinningSpells(chances.slice(0, -1)) >= 2) return { kind: "winningTwice", result: game.result };
  const wasBetter = YOUR_MOVES_BEFORE.every((plies) => (chances[turn.ply - plies] ?? 0) >= LEVEL.high);
  if (turn.before >= EVEN.high && !wasBetter) return { kind: "chanceCame", number };
  if (game.result === "drew") {
    return turn.before >= AHEAD ? { kind: "winUntil", number } : { kind: findDrawHeadline(peak, low) };
  }
  if (turn.before >= 70) {
    const moves = chances.filter((chance, ply) => ply <= turn.ply && isMine(game, ply) && chance >= 70).length;
    if (moves < 5) return { kind: "winningUntil", number };
    if (isFinal(turn, game.result, chances)) return { kind: "aheadThenLost", moves, number };
    const isLevel = turn.after >= LEVEL.low && turn.after <= LEVEL.high;
    return isLevel ? { kind: "aheadThenLevel", moves, number } : { kind: "winningUntil", number };
  }
  if (turn.before >= EVEN.high) return { kind: "doingWellUntil", number };
  if (turn.before < EVEN.low) return { kind: "harderFrom", number };
  const wasLevel = chances.slice(0, turn.ply + 1).every((chance) => chance > LEVEL.low && chance < LEVEL.high);
  return { kind: wasLevel ? "levelUntil" : "decidedOn", number };
}

function countWinningSpells(chances) {
  let spells = 0;
  let isWinning = false;
  for (const chance of chances) {
    if (!isWinning && chance >= WINNING) {
      isWinning = true;
      spells++;
    } else if (chance < 60) {
      isWinning = false;
    }
  }
  return spells;
}

export function findRivals(game, chances, { turn }) {
  const swings = findSwings(chances);
  const isYours = turn === null ? game.result === "lost" : isMine(game, turn);
  const least = turn === null ? NEARLY_BIG : Math.max(BIG_SWING, Math.abs(swings[turn].change) - CLOSE_CALL);
  const isUp = turn === null ? game.result === "won" : swings[turn].change > 0;
  return swings
    .filter(({ ply, change }) => ply !== turn && isMine(game, ply) === isYours && (isUp ? change : -change) >= least)
    .filter((swing) => !isDecided(swing))
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, MOST_RIVALS)
    .map(({ ply }) => ply);
}

const isDecided = ({ before, after }) => Math.min(before, after) >= WINNING || Math.max(before, after) <= LOSING;

export function findMoments(game, chances, { turn }, level) {
  const { swing, most } = MOMENTS[level];
  const swings = findSwings(chances);
  const candidates = swings
    .filter(({ ply, change }) => ply !== turn && (isMine(game, ply) ? -change : change) >= swing)
    .filter((move) => !isDecided(move));
  const picked = candidates.toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, most);
  const told = [...picked, ...swings.filter(({ ply }) => ply === turn)].toSorted((a, b) => a.ply - b.ply);
  return fillGaps(told, candidates)
    .map(({ ply }) => ply)
    .filter((ply) => ply !== turn);
}

function fillGaps(told, candidates) {
  return told.flatMap((move, index) => {
    const next = told[index + 1];
    const gap = next ? next.before - move.after : 0;
    if (Math.abs(gap) < UNEXPLAINED_GAP) return [move];
    const between = candidates.filter(
      ({ ply, change }) => ply > move.ply && ply < next.ply && Math.sign(change) === Math.sign(gap),
    );
    return between.length ? [move, biggest(between)] : [move];
  });
}
