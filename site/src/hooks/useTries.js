import { useEffect, useEffectEvent, useRef } from "react";
import { DOUBLE_TAP_MS } from "@/double-press.js";
import { engineProblemOf } from "@/engine/download.js";
import { askNext, goesOn, startPuzzle } from "@/game/puzzle.js";
import {
  answerWhatIf,
  canPick,
  findLateQuestion,
  findMove,
  isAnsweringQuestion,
  judgedTry,
  pathOf,
  pickPiece,
  playFollowing,
  questionFor,
  startWhatIf,
  toldOf,
  triedShown,
  withAnswer,
  withQuestion,
} from "@/game/what-if.js";
import { useAnswerTime } from "@/hooks/useAnswerTime.js";
import { prefersStillness } from "@/motion.js";
import { countUse, reportError } from "@/usage/usage.js";

const STEP_MS = 1000;
const SOLVED = { first: "solveFirst", later: "solveLater", shown: "solveShown" };
const NEW_TRY = { isStarted: false, goes: 0, wasShown: false, isCounted: false };

const questionOf = (view) =>
  view.mode === "try" ? view : (view.question ?? view.answered?.question ?? view.yours?.view.question ?? null);

export function useTries({
  engine,
  game,
  view,
  setView,
  findQuestion = () => null,
  findLate = () => null,
  isActive = true,
  isReplay = false,
  onTry,
  onSolved,
}) {
  const question = questionOf(view);
  const questionPly = question?.quiz.ply ?? null;
  const progress = useRef(new Map());
  const progressOf = (ply) => progress.current.get(ply) ?? NEW_TRY;
  const note = (ply, changes) => progress.current.set(ply, { ...progressOf(ply), ...changes });
  const startQuestion = useEffectEvent(() => {
    if (progressOf(questionPly).isStarted) return;
    note(questionPly, { isStarted: true });
    countUse("startTry");
    if (isReplay) countUse("startReplay");
  });
  useEffect(() => {
    if (isActive && questionPly !== null) startQuestion();
  }, [isActive, questionPly]);

  const answered = toldOf(view);
  const judged = judgedTry(answered);
  const judgedMove = judged && !judged.attempt.goesOn ? judged.attempt.move : null;
  const told = useRef(new WeakSet());
  const tell = useEffectEvent(() => {
    if (told.current.has(judgedMove)) return;
    told.current.add(judgedMove);
    if (!judged.attempt.isGood) {
      countUse("miss");
      return;
    }
    const { goes, wasShown, isCounted } = progressOf(judged.quiz.ply);
    const result = wasShown ? "shown" : goes > 1 ? "later" : "first";
    if (!isCounted) countUse(SOLVED[result]);
    note(judged.quiz.ply, { isCounted: true });
    onSolved(result);
  });
  useEffect(() => {
    if (judgedMove) tell();
  }, [judgedMove]);

  const isPlaying = view.mode === "whatIf" && !view.isWalked && view.step < pathOf(view).length;
  const { tried, step } = view;
  useEffect(() => {
    if (!isPlaying) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.tried === tried ? { ...current, step: current.step + 1 } : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isPlaying, tried, step, setView]);

  const startWaiting = useAnswerTime(answered.answers);
  async function ask(asked, move) {
    const finding = findLateQuestion(asked, findLate);
    if (!finding) countPlayed(asked, move);
    startWaiting(move);
    setView(asked);
    const settle = (answer) => setView((current) => withAnswer(current, move, answer));
    try {
      const question = finding ? await finding : asked.question;
      if (finding) countPlayed({ ...asked, question }, move);
      if (finding && question) setView((current) => withQuestion(current, move, question));
      settle(await answerWhatIf(engine, game, { ...asked, question }, move));
    } catch (err) {
      console.error("Couldn't answer what if", err);
      reportError(err);
      settle({ status: "failed", problem: engineProblemOf(err) });
    }
  }

  function play(move) {
    onTry();
    const question = questionFor(game, view, findQuestion);
    ask(startWhatIf(game, view, move, question), move);
  }

  const counted = useRef(new WeakSet());
  function countPlayed(asked, move) {
    if (counted.current.has(move)) return;
    counted.current.add(move);
    if (!isAnsweringQuestion(asked)) return countUse("tryAnyMove");
    const { quiz } = asked.question;
    const { isStarted, goes } = progressOf(quiz.ply);
    if (!isStarted) countUse("startOnBoard");
    if (goesOn(asked.question, move)) return countUse("solvePart");
    note(quiz.ply, { goes: goes + 1 });
  }

  const lastPlayed = useRef(null);
  const wasJustPlayedTo = (square) =>
    lastPlayed.current?.square === square && Date.now() - lastPlayed.current.at < DOUBLE_TAP_MS;

  function pick(square) {
    if (wasJustPlayedTo(square)) return null;
    const move = findMove(game, view, square);
    lastPlayed.current = move ? { square, at: Date.now() } : null;
    if (move) {
      play(move);
      return null;
    }
    const next = pickPiece(game, view, square);
    setView(next);
    return next.picked;
  }

  const noteShown = (ply) => note(ply, { wasShown: true });
  return {
    noteShown,
    pick: isActive ? pick : null,
    canDrag: (square) => isActive && canPick(game, view, square),
    askAgain() {
      const { move } = triedShown(answered);
      ask(withAnswer(answered, move, { status: "checking" }), move);
    },
    playOn() {
      countUse("showNext");
      setView(playFollowing(answered, prefersStillness()));
    },
    askNext() {
      countUse("findNext");
      setView(askNext(answered.question, judgedTry(answered).attempt.move));
    },
    startAgain: () => setView({ ...answered.question, ...startPuzzle(answered.question.quiz) }),
    showAnswer() {
      countUse("showAnswer");
      const asked = questionOf(answered);
      noteShown(asked.quiz.ply);
      setView({ ...asked, isShown: true, picked: null });
    },
  };
}
