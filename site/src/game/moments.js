import { Chess } from "chess.js";
import { colourToMove, opposite } from "@insights/board.js";
import { LEVELS } from "@insights/story.js";
import { STORIES } from "./reasons.js";

const WINNING = 80;
const REAL_SLIP = 10;

export const isPlain = ({ level }) => level === LEVELS.plain;
export const turnOf = ({ moments }) => moments.find(({ isTurn }) => isTurn) ?? null;
export const openingMoment = ({ moments }) => moments.find(({ isOnCard }) => isOnCard) ?? null;

export const isFound = (game, { ply, mine, reason }) => !mine && game.moves[ply + 1]?.uci === reason.replyUci;
export const isFair = ({ reason }) => reason.kind === "notAMistake";
export const missesSomething = ({ reason }) => reason.kind.startsWith("misses");
export const toneOf = ({ before, after }) => (after >= before ? "good" : "bad");
export const isSmall = ({ isTurn, isOnCard, reason }) => !isTurn && !isOnCard && reason.kind === "better";

export function isMissedMate({ ply, reason }, { hook }) {
  const isHook = ["missedMate", "theyMissedMate"].includes(hook?.kind) && hook.ply === ply;
  return isHook || (reason.kind === "missesMate" && reason.moves === 1);
}

export const isRepeatedByYourMiss = ({ ply, mine, isTurn, isOnCard, reason }, moments) =>
  !mine &&
  !isTurn &&
  !isOnCard &&
  moments.some((next) => next.ply === ply + 1 && missesSomething(next) && next.reason.best === reason.reply);

export function arrowOf(game, moment, position = moment.ply + 1) {
  const { ply, mine, reason } = moment;
  const isMissed = missesSomething(moment);
  const uci = isMissed ? reason.bestUci : reason.replyUci;
  if (!uci || isFair(moment)) return null;
  const mover = colourToMove(ply);
  const piece = new Chess(game.positions[position]).get(uci.slice(0, 2));
  if (piece?.color !== (isMissed ? mover : opposite(mover))) return null;
  return { uci, tone: isMissed === mine ? "good" : "bad" };
}

export function losingMove({ isFinal }, { before }) {
  if (isFinal) return "decided";
  return before >= WINNING ? "letGo" : "lostLead";
}

export function slipBehindSuccess(game, analysis) {
  const { story, moments } = analysis;
  if (game.result === "lost" || STORIES[story.kind] || turnOf(analysis)?.mine) return null;
  const slips = moments.filter(
    (moment) => moment.mine && !moment.isTurn && !isFair(moment) && moment.before - moment.after >= REAL_SLIP,
  );
  return slips.toSorted((a, b) => b.before - b.after - (a.before - a.after))[0] ?? null;
}
