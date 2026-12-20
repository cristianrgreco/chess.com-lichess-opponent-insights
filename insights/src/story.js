import { moveNumber } from "./board.js";
import { isMine } from "./game.js";

const SHORTEST_GAME = 10;
const BIG_SWING = 15;
const AHEAD = 65;
const WINNING = 80;
const LOSING = 20;
const CONTROL = 58;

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
  const { moves, result, ending } = game;
  if (moves.length < SHORTEST_GAME) return { kind: "tooShort", turn: null };

  const swings = findSwings(chances);
  const yours = swings.filter(({ ply, change }) => isMine(game, ply) && change <= -BIG_SWING);
  const theirs = swings.filter(({ ply, change }) => !isMine(game, ply) && change >= BIG_SWING);
  const reached = chances.slice(0, -1);
  const facts = {
    yours,
    theirs,
    peak: Math.max(...reached),
    low: Math.min(...reached),
    end: chances.at(-1),
    decisive: findDecisive(result, yours, theirs),
    missed: yours.filter(({ ply, after }) =>
      theirs.some((gift) => gift.ply === ply - 1 && gift.after >= AHEAD && after < gift.after - BIG_SWING),
    ),
  };
  const kind = findKind({ result, ending, plies: moves.length }, facts);
  const turn = findTurn(kind, facts);
  return { kind, turn: turn?.ply ?? null, headline: findHeadline(kind, turn, game, chances, facts) };
}

function findDecisive(result, yours, theirs) {
  if (result === "lost") return yours.findLast(({ before, after }) => before >= 40 && after < 40);
  if (result === "won") return theirs.findLast(({ before, after }) => before <= 60 && after > 60);
  return (
    yours.findLast(({ before, after }) => before >= 70 && after < 70) ??
    theirs.findLast(({ before, after }) => before <= 30 && after > 30)
  );
}

function findKind({ result, ending, plies }, { yours, peak, low, end, decisive, missed }) {
  if (result === "lost") {
    if (ending === "time" && end >= 50) return "outOfTimeAhead";
    if (ending === "resignation" && end >= 40) return "resignedEven";
    if (peak >= WINNING) return "thrownAway";
    if (missed.length) return "missedChance";
    if (!decisive) return "outplayed";
    return plies <= 40 ? "lostEarly" : "lostInOneMove";
  }
  if (result === "won") {
    if (ending === "time" && end <= 50) return "savedByClock";
    if (low <= LOSING) return "comeback";
    if (!decisive) return "steadyWin";
    return yours.length ? "wonByTheirMistake" : "punishedMistake";
  }
  if (peak >= WINNING) return "winNotTaken";
  return low <= LOSING ? "savedDraw" : "evenDraw";
}

const biggest = (swings) =>
  swings.length ? swings.reduce((a, b) => (Math.abs(b.change) > Math.abs(a.change) ? b : a)) : undefined;

function findTurn(kind, { yours, theirs, decisive, missed }) {
  switch (kind) {
    case "thrownAway":
    case "winNotTaken":
      return biggest(yours.filter(({ before }) => before >= AHEAD)) ?? decisive ?? biggest(yours);
    case "comeback":
      return biggest(theirs.filter(({ before }) => before <= 50)) ?? decisive ?? biggest(theirs);
    case "missedChance":
      return decisive ?? biggest(missed);
    case "savedDraw":
      return biggest(theirs);
    case "evenDraw":
    case "outOfTimeAhead":
    case "savedByClock":
    case "resignedEven":
    case "outplayed":
      return undefined;
    default:
      return decisive ?? biggest([...yours, ...theirs]);
  }
}

function findHeadline(kind, turn, game, chances, { low, end }) {
  const number = turn && moveNumber(turn.ply);
  switch (kind) {
    case "outOfTimeAhead":
      return { kind: "outOfTimeAhead" };
    case "savedByClock":
      return { kind: end <= 30 ? "losingButTheyRanOut" : "theyRanOutFirst" };
    case "resignedEven":
      return { kind: "resignedEven" };
    case "outplayed":
      return { kind: "outplayed" };
    case "evenDraw":
      return { kind: "evenDraw" };
    case "savedDraw":
      return { kind: "savedDraw", low };
  }
  if (!turn) return { kind: game.result === "won" ? "betterThroughout" : "theyWereBetter" };
  if (kind === "comeback") return { kind: "comeback", low };
  if (game.result === "won") return headlineOfWin(turn, number, chances);
  return headlineOfLoss(turn, number, game, chances);
}

function headlineOfWin(turn, number, chances) {
  const later = chances.slice(turn.ply + 2);
  if (later.every((chance) => chance >= CONTROL)) return { kind: "inControl", number };
  return { kind: turn.after >= 60 ? "gotTheLead" : "doorOpened", number };
}

function headlineOfLoss(turn, number, game, chances) {
  if (countWinningSpells(chances.slice(0, -1)) >= 2) return { kind: "winningTwice", result: game.result };
  if (game.result === "drew") return { kind: "winUntil", number };
  if (turn.before >= 70) {
    const moves = chances.filter((chance, ply) => ply <= turn.ply && isMine(game, ply) && chance >= 70).length;
    return moves >= 5 ? { kind: "aheadThenLost", moves, number } : { kind: "winningUntil", number };
  }
  if (turn.before >= CONTROL) return { kind: "doingWellUntil", number };
  return { kind: turn.before >= 42 ? "levelUntil" : "harderFrom", number };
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

export function findMoments(game, chances, { turn }, level) {
  const { swing, most } = MOMENTS[level];
  const candidates = findSwings(chances).filter(
    ({ ply, change }) => ply !== turn && (isMine(game, ply) ? -change : change) >= swing,
  );
  return candidates
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, most)
    .map(({ ply }) => ply)
    .toSorted((a, b) => a - b);
}
