import { isMine } from "@insights/game.js";
import { findSwings, LEVELS } from "@insights/story.js";
import { STORIES } from "./reasons.js";

const WINNING = 80;
const AHEAD = 60;
const REAL_SLIP = 10;
const BIG_SLIP = 15;

export const isPlain = ({ level }) => level === LEVELS.plain;
export const turnOf = ({ moments }) => moments.find(({ isTurn }) => isTurn) ?? null;
export const openingMoment = ({ moments }) => moments.find(({ isOnCard }) => isOnCard) ?? null;

export const isFound = (game, { ply, mine, reason }) => !mine && game.moves[ply + 1]?.uci === reason.replyUci;
export const isFair = ({ reason }) => reason.kind === "notAMistake";
export const missesSomething = ({ reason }) => reason.kind.startsWith("misses");
export const isAboutBetterMove = (moment) => moment.mine || missesSomething(moment);
export const answerPlyOf = (moment) => (isAboutBetterMove(moment) ? moment.ply : moment.ply + 1);
export const answerOf = (moment) => (isAboutBetterMove(moment) ? moment.reason.bestMoves : moment.reason.replyMoves);
export const toneOf = ({ before, after }) => (after >= before ? "good" : "bad");
export const toneOfMark = (moment) => (isFair(moment) ? "on" : toneOf(moment));
export const isSmall = ({ isTurn, isOnCard, reason, before, after }) =>
  !isTurn && !isOnCard && reason.kind === "better" && Math.abs(after - before) < BIG_SLIP;

export function isMissedMate({ ply, reason }, { hook }) {
  const isHook = ["missedMate", "theyMissedMate"].includes(hook?.kind) && hook.ply === ply;
  return isHook || (reason.kind === "missesMate" && reason.moves === 1);
}

export const isRepeatedByYourMiss = ({ ply, mine, isTurn, isOnCard, reason }, moments) =>
  !mine &&
  !isTurn &&
  !isOnCard &&
  moments.some((next) => next.ply === ply + 1 && missesSomething(next) && next.reason.best === reason.reply);

export function arrowOf(moment) {
  const isMissed = missesSomething(moment);
  const uci = isMissed ? moment.reason.bestUci : moment.reason.replyUci;
  if (!uci || isFair(moment)) return null;
  return { uci, tone: isMissed === moment.mine ? "good" : "bad" };
}

export function howItTurned({ result }, { story }, { mine, before }) {
  if (result === "won" || (result === "drew" && !mine)) return "turned";
  if (story.isFinal) return "decided";
  if (before >= WINNING) return "letGo";
  return before >= AHEAD ? "lostLead" : "turned";
}

const canHideSlip = (game, analysis) =>
  game.result !== "lost" && !STORIES[analysis.story.kind] && !turnOf(analysis)?.mine;

export function isAdviceKnown(game, analysis) {
  if (analysis.phase === "complete" || !canHideSlip(game, analysis)) return true;
  const explained = new Set(analysis.moments.map(({ ply }) => ply));
  return !findSwings(analysis.chances).some(
    ({ ply, change }) => isMine(game, ply) && change <= -REAL_SLIP && !explained.has(ply),
  );
}

export function slipBehindSuccess(game, analysis) {
  if (!canHideSlip(game, analysis)) return null;
  const slips = analysis.moments.filter(
    (moment) => moment.mine && !moment.isTurn && !isFair(moment) && moment.before - moment.after >= REAL_SLIP,
  );
  return slips.toSorted((a, b) => b.before - b.after - (a.before - a.after))[0] ?? null;
}
