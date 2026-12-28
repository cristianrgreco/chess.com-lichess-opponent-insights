import { formatClock } from "@insights/clocks.js";
import { t, tCount } from "@/shared/i18n.js";

const LONGEST_COUNTED_SECONDS = 90;

const countSeconds = (seconds) => Math.max(1, Math.round(seconds));
const HALF_OR_SO = {
  overHalf: "hookOverHalfOfClockText",
  half: "hookHalfOfClockText",
  third: "hookThirdOfClockText",
};

const tellTimeLeft = (kind, seconds) => (seconds < 1 ? t(`${kind}Less`) : tCount(kind, Math.floor(seconds)));
const seeMove = ({ number }) => t("hookSeeMoveButton", number);

function describeThink(kind, { seconds, number }) {
  return seconds > LONGEST_COUNTED_SECONDS
    ? t(`${kind}ClockTitle`, formatClock(seconds), number)
    : tCount(`${kind}Title`, countSeconds(seconds), number);
}

function describeTimeLeft({ left, initial }) {
  return left < initial ? t("hookMostOfYourTimeText", formatClock(initial)) : t("hookPlentyOfTimeText");
}

function describeEnd({ moves, yourClock, theirClock }) {
  return yourClock === undefined
    ? t("hookMovesText", moves)
    : t("hookMovesAndClocksText", moves, formatClock(yourClock), formatClock(theirClock));
}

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
    text: tellTimeLeft("hookClockRanOutAheadText", seconds),
    button: t("hookClockButton"),
  }),
  closeWin: ({ seconds }) => ({
    title: tellTimeLeft("hookCloseWinTitle", seconds),
    text: t("hookCloseWinText"),
    button: t("hookClockButton"),
  }),
  closeLoss: ({ seconds }) => ({
    title: tellTimeLeft("hookCloseLossTitle", seconds),
    text: t("hookCloseLossText"),
    button: t("hookClockButton"),
  }),
  resignedWithTime: (hook) => ({
    title: t("hookResignedWithTimeTitle", formatClock(hook.left)),
    text: describeTimeLeft(hook),
    button: t("hookTurnButton"),
  }),
  lostWithTime: (hook) => ({
    title: t("hookLostWithTimeTitle", formatClock(hook.left)),
    text: describeTimeLeft(hook),
    button: t("hookTurnButton"),
  }),
  hugeThink: (hook) => ({
    title: describeThink("hookHugeThink", hook),
    text: t(HALF_OR_SO[hook.share], hook.number),
    button: seeMove(hook),
  }),
  longThink: (hook) => ({
    title: describeThink("hookLongThink", hook),
    text: t("hookLongThinkText"),
    button: seeMove(hook),
  }),
  theyThoughtThenLost: ({ seconds, number }) => ({
    title: t("hookTheyThoughtTitle", formatClock(seconds)),
    text: t("hookTheyThoughtText", number),
    button: t("hookTheyThoughtButton"),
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
const describeLink = () => ({
  title: t("hookWhereTurnedTitle"),
  text: t("postgameLinkText"),
  button: t("postgameLinkButton"),
});
export const describeCard = ({ hook, words, isLink }) => (isLink ? describeLink() : (words ?? describeHook(hook)));
