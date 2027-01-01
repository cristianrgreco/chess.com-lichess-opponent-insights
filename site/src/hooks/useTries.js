import { useEffect, useEffectEvent, useRef } from "react";
import { DOUBLE_TAP_MS } from "@/double-press.js";
import { engineProblemOf } from "@/engine/download.js";
import { askNext, goesOn, judge, startPuzzle } from "@/game/puzzle.js";
import {
  CHECKING,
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
} from "@/game/what-if.js";
import { useAnswerTime } from "@/hooks/useAnswerTime.js";
import { prefersStillness } from "@/motion.js";
import { countUse, reportError } from "@/usage/usage.js";

const STEP_MS = 1000;
const SOLVED = { first: "solveFirst", later: "solveLater", shown: "solveShown" };
const NEW_TRY = { isStarted: false, goes: 0, wasShown: false, isSolved: false };

const questionOf = (view) =>
  view.mode === "try" ? view : (view.question ?? view.answered?.question ?? view.yours?.view.question ?? null);

export function useTries({
  engine,
  game,
  view,
  setView,
  answers,
  noteAnswer,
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
  function start(ply, how = null) {
    if (progressOf(ply).isStarted) return;
    note(ply, { isStarted: true });
    if (how) countUse(how);
    countUse("startTry");
    if (isReplay) countUse("startReplay");
  }
  const startQuestion = useEffectEvent(() => start(questionPly));
  useEffect(() => {
    if (isActive && questionPly !== null) startQuestion();
  }, [isActive, questionPly]);

  function solve(question, result) {
    const { ply } = question.quiz;
    if (!progressOf(ply).isSolved) countUse(SOLVED[result]);
    note(ply, { isSolved: true });
    onSolved(result, question);
  }

  const unjudged = useRef(new Map());
  const judgeAnswered = useEffectEvent(() => {
    for (const [move, { question, result }] of unjudged.current) {
      const verdict = judge(question, move, answers.get(move)?.moment);
      if (!verdict) continue;
      unjudged.current.delete(move);
      if (verdict.isGood) solve(question, result);
      else countUse("miss");
    }
  });
  useEffect(() => judgeAnswered(), [answers]);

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

  const answered = toldOf(view);
  const startWaiting = useAnswerTime(answered);
  async function ask(asked, move) {
    const finding = findLateQuestion(asked, findLate);
    if (!finding) noteTry(asked, move);
    startWaiting(move);
    noteAnswer(move, CHECKING);
    setView(asked);
    let { question } = asked;
    try {
      if (finding) {
        question = await finding;
        noteTry({ ...asked, question }, move);
        noteAnswer(move, { ...CHECKING, question });
      }
      noteAnswer(move, { ...(await answerWhatIf(engine, game, { ...asked, question }, move)), question });
    } catch (err) {
      console.error("Couldn't answer what if", err);
      reportError(err);
      noteAnswer(move, { status: "failed", problem: engineProblemOf(err), question });
    }
  }

  const hasPlayed = useRef(false);
  function play(move) {
    onTry();
    if (!hasPlayed.current && view.mode !== "try") countUse("findBoard");
    hasPlayed.current = true;
    ask(startWhatIf(game, view, move, questionFor(game, view, findQuestion)), move);
  }

  const noted = useRef(new WeakSet());
  function noteTry(asked, move) {
    if (noted.current.has(move)) return;
    noted.current.add(move);
    if (!isAnsweringQuestion(asked)) return countUse("tryAnyMove");
    const { question } = asked;
    const { ply } = question.quiz;
    start(ply, "startOnBoard");
    const { goes, wasShown } = progressOf(ply);
    if (goesOn(question, move)) return countUse("solvePart");
    note(ply, { goes: goes + 1 });
    unjudged.current.set(move, { question, result: wasShown ? "shown" : goes > 0 ? "later" : "first" });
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
      ask(answered, move);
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
