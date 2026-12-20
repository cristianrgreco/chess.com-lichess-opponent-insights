import { moveNumber } from "@insights/board.js";
import { isFair, isPlain, toneOf, turnOf } from "@/game/moments.js";
import { describeDecision, describeMoment, describeSwing, formatMoves, moveName, nameMove } from "@/text/describe.js";

export function describeCard(text, game, analysis, { view, moment, quiz, reply }) {
  if (view.mode === "line") return describeLine(text, game, analysis, view);
  if (view.mode === "try") return describeQuiz(text, game, analysis, view);
  const buttons = momentButtons(text, moment, quiz, reply);
  if (view.selected === null) return { ...describeDecision(text, game, analysis), buttons };
  const turn = turnOf(analysis);
  const isMate = describeMoment(text, game, analysis, moment)[0] === text.t("mateHere");
  return {
    heading: moveName(game, moment.ply),
    swing: isMate || isFair(moment) ? "" : describeSwing(text, moment, analysis.level),
    isGood: toneOf(moment) === "good",
    sentences: describeMoment(text, game, analysis, moment),
    buttons: [
      ...buttons.filter(({ action }) => action !== "showReply"),
      {
        action: "backToMain",
        label: turn ? text.t("backToMove", { number: moveNumber(turn.ply) }) : text.t("backToGame"),
      },
    ],
  };
}

function momentButtons({ t }, moment, quiz, reply) {
  return [
    quiz && { action: "startQuiz", label: quizLabel(t, quiz), isMain: true },
    (moment ? !isFair(moment) : quiz) &&
      !quiz?.isMate && {
        action: "showBest",
        label: t(moment?.mine || !moment ? "showBetter" : "showMove"),
      },
    reply && { action: "showReply", label: t("showReply") },
  ].filter(Boolean);
}

function quizLabel(t, { ply, isMate, isSafeMove, isReply }) {
  if (isMate) return t("findMate");
  if (isSafeMove) return t("findSafe");
  return t(isReply ? "findAgain" : "tryAgain", { number: moveNumber(ply) });
}

function describeLine({ t }, game, analysis, { line }) {
  const moves = formatMoves(
    line.start,
    line.moves.map(({ san }) => san),
  );
  const suffix = isPlain(analysis) ? "_plain" : "";
  const isReply = line.kind === "reply";
  return {
    heading: isReply
      ? t("afterMove", { move: moveName(game, line.start - 1) })
      : nameMove(line.start, line.moves[0].san),
    sentences: [t(`${isReply ? "replyLine" : "bestLine"}${suffix}`, { moves, chance: Math.round(line.chance) })],
    buttons: [{ action: "backToMoment", label: t("backToGame") }],
  };
}

function describeQuiz(text, game, analysis, { quiz, attempt, isShown }) {
  const { t } = text;
  const back = { action: "backToMoment", label: t("backToGame") };
  if (!attempt) {
    const side = t(quiz.ply % 2 === 0 ? "white" : "black");
    const prompt = t(quiz.isMate ? "matePrompt" : "tryPrompt", {
      number: moveNumber(quiz.ply),
      side,
      move: quiz.played,
    });
    return {
      heading: t(quiz.isMate ? "findMate" : "whatWouldYouPlay"),
      sentences: [isShown ? t("itWas", { move: quiz.answer }) : prompt],
      buttons: [quiz.isMate && !isShown && { action: "showAnswer", label: t("showMe") }, back].filter(Boolean),
    };
  }
  const { move, status } = attempt;
  if (status === "checking") return { heading: t("thinking", { move: move.san }), sentences: [], buttons: [back] };
  if (status === "failed") {
    return { heading: t("problem_engine"), sentences: [t("problem_engineWhy")], buttons: [back] };
  }
  const takeBack = { action: "takeBack", label: t("takeBack"), isMain: !attempt.isGood };
  return {
    ...describeVerdict(text, analysis, quiz, attempt),
    buttons: attempt.isGood ? [back, takeBack] : [takeBack, back],
  };
}

function describeVerdict({ t }, analysis, quiz, { move, isGood, chance, reply }) {
  if (quiz.isMate) {
    return {
      heading: isGood ? t("isMate") : t("notMate", { move: move.san }),
      isGood,
      sentences: [isGood ? t("isMateWhy", { move: move.san, played: quiz.played }) : t("takeBackAndLook")],
    };
  }
  const suffix = isPlain(analysis) ? "_plain" : "";
  const why = reply
    ? t(`${isGood ? "worksWhy" : "notItWhy"}${suffix}`, { reply, chance: Math.round(chance) })
    : t(isGood ? "endsGame" : "takeBackAndLook");
  return {
    heading: t(isGood ? "works" : "notIt", { move: move.san }),
    swing: suffix ? "" : t("accuracy", { accuracy: Math.round(chance) }),
    isGood,
    sentences: [why],
  };
}
