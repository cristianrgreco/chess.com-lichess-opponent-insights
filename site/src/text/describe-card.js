import { Chess } from "chess.js";
import { moveNumber } from "@insights/board.js";
import { expectedMove, isFair, isPlain, isPlayedOut, toneOf, turnOf } from "@/game/moments.js";
import {
  describeDecision,
  describeMoment,
  describeReason,
  describeSwing,
  formatMoves,
  moveName,
  nameMove,
} from "@/text/describe.js";

export function describeCard(text, game, analysis, { view, moment, quiz, reply, isRevealed, isElsewhere = false }) {
  if (view.mode === "line") return describeLine(text, game, analysis, view, moment);
  if (view.mode === "try") return describeQuiz(text, game, analysis, view);
  const wayBack = isElsewhere && {
    action: "backToMoment",
    label: text.t("backToMove", { number: moveNumber(moment.ply) }),
    isMain: true,
  };
  const buttons = wayBack ? [wayBack] : momentButtons(text, moment, quiz, reply);
  if (view.selected === null) return { ...describeDecision(text, game, analysis, { isRevealed }), buttons };
  const turn = turnOf(analysis);
  const isMate = describeMoment(text, game, analysis, moment)[0] === text.t("mateHere");
  return {
    heading: moveName(game, moment.ply),
    swing: isMate || isFair(moment) ? "" : describeSwing(text, moment, analysis.level),
    isGood: toneOf(moment) === "good",
    sentences: describeMoment(text, game, analysis, moment, { isRevealed }),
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

function describeLine(text, game, analysis, { line }, moment) {
  const { t } = text;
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
    sentences: [
      moment && !isReply && describeReason(text, game, moment, analysis.level, { isRevealed: true }),
      t(`${isReply ? "replyLine" : "bestLine"}${suffix}`, { moves, chance: Math.round(line.chance) }),
    ].filter(Boolean),
    buttons: [{ action: "backToMoment", label: t("backToGame") }],
  };
}

function describePrompt({ t, language }, { quiz, step, answer }) {
  const total = (quiz.line.length + 1) / 2;
  if (answer) return [t("nextPrompt", { reply: answer.san, number: step + 1, total })];
  const side = t(quiz.ply % 2 === 0 ? "white" : "black");
  const key = quiz.isMate ? "matePrompt" : "tryPrompt";
  const prompt = t(key, { number: moveNumber(quiz.ply), side, move: quiz.played });
  return total > 1 ? [prompt, t("linePrompt", { movesCount: language.countMoves(total) })] : [prompt];
}

function describeQuiz(text, game, analysis, view) {
  const { t } = text;
  const { quiz, step, attempt, isShown } = view;
  const back = { action: "backToMoment", label: t("backToGame") };
  if (!attempt) {
    const canShow = expectedMove(view) !== null && !isShown;
    return {
      heading: t(quiz.isMate ? "findMate" : step > 0 ? "whatNext" : "whatWouldYouPlay"),
      sentences: isShown ? [t("itWas", { move: expectedMove(view) })] : describePrompt(text, view),
      buttons: [canShow && { action: "showAnswer", label: t("showMe") }, back].filter(Boolean),
    };
  }
  const { move, status } = attempt;
  if (status === "checking") return { heading: t("thinking", { move: move.san }), sentences: [], buttons: [back] };
  if (status === "failed") {
    return { heading: t("problem_engine"), sentences: [t("problem_engineWhy")], buttons: [back] };
  }
  if (attempt.isOnLine && !isPlayedOut(view)) {
    return {
      heading: t("works", { move: move.san }),
      isGood: true,
      sentences: [t("theyAnswer", { reply: attempt.reply })],
      buttons: [back],
    };
  }
  if (attempt.isOnLine) {
    const isLine = quiz.line.length > 1;
    return {
      heading: isLine ? t("playedOut") : t("works", { move: move.san }),
      isGood: true,
      sentences: [describeWin(text, analysis, view)],
      buttons: [back, { action: "startAgain", label: t("startAgain") }],
    };
  }
  const takeBack = { action: "takeBack", label: t("takeBack"), isMain: !attempt.isGood };
  return {
    ...describeVerdict(text, analysis, quiz, attempt),
    buttons: attempt.isGood ? [back, takeBack] : [takeBack, back],
  };
}

const WINS_A_PIECE = ["missesPiece", "pieceMovedIntoDanger", "pieceLeft", "ignoredThreat"];

export function describePracticeCard(text, game, analysis, { view, moment, isSolved, isLast }) {
  const { t } = text;
  const card = describeQuiz(text, game, analysis, view);
  const isStart = !view.attempt && !view.isShown && view.step === 0;
  const others = card.buttons
    .filter(({ action }) => action !== "backToMoment")
    .map((button) => (isSolved ? { ...button, isMain: false } : button));
  return {
    ...card,
    sentences: isStart ? [describeReason(text, game, moment, analysis.level), ...card.sentences] : card.sentences,
    buttons: isSolved
      ? [{ action: "next", label: t(isLast ? "practiceFinish" : "practiceNext"), isMain: true }, ...others]
      : [...others, { action: "skip", label: t("practiceSkip") }],
  };
}

function describeWin({ t, language }, analysis, { quiz, attempt }) {
  const { gain, square, piece } = quiz.wins;
  if (attempt.move.san.endsWith("#")) return t("endsGame");
  if (piece && WINS_A_PIECE.includes(quiz.wins.kind)) return t("wonPiece", { piece });
  if (gain) return t("wonIt", { trade: language.trade(quiz.wins) });
  if (attempt.move.san.includes("=")) return t("promotedIt", { square });
  return isPlain(analysis) ? t("worksWhy_plain") : t("nowAt", { chance: Math.round(quiz.top) });
}

function describeVerdict({ t }, analysis, quiz, { move, isGood, chance, reply }) {
  const isOver = new Chess(move.fen).isGameOver();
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
    : t(isGood ? (isOver ? "endsGame" : "worksWhy_plain") : "takeBackAndLook");
  return {
    heading: t(isGood ? "works" : "notIt", { move: move.san }),
    swing: suffix ? "" : t("accuracy", { accuracy: Math.round(chance) }),
    isGood,
    sentences: [why],
  };
}
