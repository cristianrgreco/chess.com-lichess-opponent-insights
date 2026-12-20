import { t, tCount } from "@/shared/i18n.js";

const LONGEST_COUNTED_SECONDS = 90;

const toClock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const countSeconds = (seconds) => Math.max(1, Math.round(seconds));
const seeMove = ({ number }) => t("hookSeeMoveButton", number);

function describeThink(kind, { seconds, number }) {
  return seconds > LONGEST_COUNTED_SECONDS
    ? t(`${kind}ClockTitle`, toClock(seconds), number)
    : tCount(`${kind}Title`, countSeconds(seconds), number);
}

function describeTimeLeft({ left, initial }) {
  return left < initial ? t("hookMostOfYourTimeText", toClock(initial)) : t("hookPlentyOfTimeText");
}

function describeEnd({ moves, yourClock, theirClock }) {
  return yourClock === undefined
    ? t("hookMovesText", moves)
    : t("hookMovesAndClocksText", moves, toClock(yourClock), toClock(theirClock));
}

const SIZES = { queen: "Queen", rook: "Rook", piece: "Piece", material: "Material" };

const DESCRIPTIONS = {
  missedMate: ({ number, played }) => ({
    title: t("hookMissedMateTitle"),
    text: t("hookMissedMateText", number, played),
    button: t("hookMissedMateButton"),
  }),
  theyMissedMate: ({ number, played }) => ({
    title: t("hookTheyMissedMateTitle"),
    text: t("hookTheyMissedMateText", number, played),
    button: t("hookTheyMissedMateButton"),
  }),
  missedPiece: ({ piece, by, number, played }) => ({
    title: t("hookMissedPieceTitle", t(`hookTaken_${piece}`)),
    text: t("hookMissedPieceText", number, t(`hookTakenBy_${by}`), played),
    button: t("hookMissedPieceButton"),
  }),
  theyMissedPiece: ({ piece, by, number, played }) => ({
    title: t("hookTheyMissedPieceTitle", t(`hookTaken_${piece}`)),
    text: t("hookTheyMissedPieceText", number, t(`hookTakenBy_${by}`), played),
    button: t("hookTheyMissedPieceButton"),
  }),
  clockRanOutAhead: ({ material, seconds }) => ({
    title: t("hookClockRanOutAheadTitle", material),
    text: tCount("hookClockRanOutAheadText", countSeconds(seconds)),
    button: t("hookClockButton"),
  }),
  closeWin: ({ seconds }) => ({
    title: tCount("hookCloseWinTitle", countSeconds(seconds)),
    text: t("hookCloseWinText"),
    button: t("hookClockButton"),
  }),
  closeLoss: ({ seconds }) => ({
    title: tCount("hookCloseLossTitle", countSeconds(seconds)),
    text: t("hookCloseLossText"),
    button: t("hookClockButton"),
  }),
  resignedWithTime: (hook) => ({
    title: t("hookResignedWithTimeTitle", toClock(hook.left)),
    text: describeTimeLeft(hook),
    button: t("hookTurnButton"),
  }),
  lostWithTime: (hook) => ({
    title: t("hookLostWithTimeTitle", toClock(hook.left)),
    text: describeTimeLeft(hook),
    button: t("hookTurnButton"),
  }),
  hugeThink: (hook) => ({
    title: describeThink("hookHugeThink", hook),
    text: t(hook.share === "half" ? "hookHalfOfClockText" : "hookThirdOfClockText", hook.number),
    button: seeMove(hook),
  }),
  longThink: (hook) => ({
    title: describeThink("hookLongThink", hook),
    text: t("hookLongThinkText"),
    button: seeMove(hook),
  }),
  theyThoughtThenLost: ({ seconds, number }) => ({
    title: t("hookTheyThoughtTitle", toClock(seconds)),
    text: t("hookTheyThoughtText", number),
    button: t("hookTheyThoughtButton"),
  }),
  lostQueen: (hook) => ({
    title: t("hookQueenGoneTitle", hook.number),
    text: t("hookQueenGoneText"),
    button: seeMove(hook),
  }),
  comeback: ({ material, number }) => ({
    title: t("hookComebackTitle", material),
    text: t("hookComebackText", number),
    button: t("hookComebackButton"),
  }),
  aheadUntil: (hook) => ({
    title: t("hookAheadUntilTitle", hook.material, hook.number),
    text: t("hookAheadUntilText"),
    button: seeMove(hook),
  }),
  aheadForGood: (hook) => ({
    title: t("hookAheadForGoodTitle", hook.number),
    text: t(`hookWon${SIZES[hook.size]}Text`),
    button: seeMove(hook),
  }),
  heldUntil: (hook) => ({
    title: t("hookHeldUntilTitle", hook.number),
    text: t(`hookLost${SIZES[hook.size]}Text`),
    button: seeMove(hook),
  }),
  whatWon: (hook) => ({
    title: t("hookWhatWonTitle"),
    text: describeEnd(hook),
    button: t("hookWhatWonButton"),
  }),
  whereTurned: (hook) => ({
    title: t("hookWhereTurnedTitle"),
    text: describeEnd(hook),
    button: t("hookTurnButton"),
  }),
  couldWin: (hook) => ({
    title: t("hookCouldWinTitle"),
    text: describeEnd(hook),
    button: t("hookCouldWinButton"),
  }),
};

export const describeHook = (hook) => DESCRIPTIONS[hook.kind](hook);
export const describeCard = ({ hook, words }) => words ?? describeHook(hook);
