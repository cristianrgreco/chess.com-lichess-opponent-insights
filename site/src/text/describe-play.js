import { moveNumber } from "@insights/board.js";
import { nameMove } from "./describe.js";

function describeGoal({ t }, { name, moves, chance }, rating, site) {
  const strength = site ? t("ratedOn", { rating, site }) : rating;
  return t(name === "win" ? "goalIs_win" : "goalIs", { moves, chance, rating: strength });
}

export function describePosition(text, position, { rating, site, place, total, isDone, isChecked }) {
  const { t } = text;
  const { game, ply, before, after, times, goal } = position;
  return {
    heading: t(`goal_${goal.name}`),
    verdict: isDone ? "good" : null,
    note: total > 1 ? t("placeOf", { number: place + 1, total }) : "",
    sentences: [
      t(`playFrom_${game.result}`, {
        number: moveNumber(ply),
        opponent: game.players.opponent.name ?? t("opponentFallback"),
        before: Math.round(before),
        after: Math.round(after),
      }),
      times > 1 && t("timesHad", { count: times }),
    ].filter(Boolean),
    aim: `${describeGoal(text, goal, rating, site)} ${t(isChecked ? "goalChecked" : "checkingWhy")}`,
  };
}

export function describePlay(text, position, play, options) {
  const { t } = text;
  const link = { action: "back", label: options.back };
  if (play.problem) return { ...describeProblem(text, play.problem), link };
  if (play.slip) return describeSlip(text, play);
  if (play.end) return { ...describeEnd(text, position, play, options), link };
  if (play.hint) {
    const heading = t("hintHeading", { move: nameMove(play.ply, play.hint.san) });
    return { heading, sentences: [t("hintWhy")], buttons: [], link };
  }
  return { ...describeTurn(text, position, play), link };
}

const describeProblem = ({ t }, problem) => ({
  heading: t(`problem_${problem}`),
  sentences: [t(`problem_${problem}Why`)],
  buttons: problem === "download" ? [{ action: "tryAgain", label: t("tryRequestAgain"), isMain: true }] : [],
});

const describeSlip = ({ t }, { ply, tried, slip }) => ({
  heading: t("playSlipped", { move: nameMove(ply - 1, tried) }),
  swing: `${Math.round(slip.before)}% → ${Math.round(slip.after)}%`,
  sentences: [],
  buttons: [
    { action: "takeBack", label: t("takeBack"), isMain: true },
    { action: "showBetter", label: t("showBetter") },
    { action: "playOn", label: t("playAnyway") },
  ],
});

function describeTurn({ t }, { goal: { name, moves: total, chance: target } }, { moves, chance }) {
  const number = Math.min(moves + 1, total);
  return {
    heading: total === Infinity ? t("playMove", { number }) : t("playMoveOf", { number, total }),
    sentences: [
      t("playNow", { chance: Math.round(chance) }),
      name === "win" ? t("playGoal_win") : t("playGoal", { target }),
    ],
    buttons: moves > 0 ? [{ action: "takeBack", label: t("undo") }] : [],
  };
}

function describeEnd(
  { t, tCount },
  { goal },
  { end, isGood, moves, takenBack, line },
  { then, harder, canGoOn, countDone },
) {
  const isCompared = !["mate", "resigned", "drawn"].includes(end);
  const next = canGoOn && { action: "next", label: t("playNext"), isMain: isGood, isOnward: true };
  const stronger = harder && { action: "harder", label: t("harder", { rating: harder }), isMain: !canGoOn };
  const again = { action: "startAgain", label: t("startAgain"), isMain: true };
  return {
    heading:
      { mate: t("ending_checkmate"), drawn: t("playDrawn") }[end] ??
      t(`${isGood ? "playEnd" : "playMiss"}_${goal.name}`),
    verdict: isGood ? "good" : null,
    sentences: [
      end === "resigned" && t("playResigned"),
      isCompared
        ? tCount("playCompared", moves, {
            chance: Math.round(line.at(-1)),
            then: Math.round(then[Math.min(moves, then.length - 1)]),
          })
        : tCount("playMoves", moves),
      takenBack > 0 && tCount("playTaken", takenBack),
      isGood && countDone > 0 && t("allDone", { count: countDone }),
    ].filter(Boolean),
    buttons: (isGood ? [next, stronger] : [again, next]).filter(Boolean),
  };
}
