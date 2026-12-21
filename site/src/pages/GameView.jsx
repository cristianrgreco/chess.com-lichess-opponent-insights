import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { moveNumber } from "@insights/board.js";
import { Board } from "@/components/Board.jsx";
import { Card } from "@/components/Card.jsx";
import { Chart, TimeBars } from "@/components/Chart.jsx";
import { Compared } from "@/components/Compared.jsx";
import { Moments } from "@/components/Moments.jsx";
import { MoveList } from "@/components/MoveList.jsx";
import { GameFrame, Position } from "@/components/GameFrame.jsx";
import { NextGame, NextGameLink, useNextGame } from "@/components/NextGame.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { StepButtons } from "@/components/StepButtons.jsx";
import { Feedback } from "@/components/Feedback.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import {
  answerObjection,
  arrowOf,
  askForLine,
  bestLineOf,
  continueFrom,
  findObjection,
  insightKeyOf,
  isAllLearned,
  nextInsight,
  isFair,
  isPlain,
  mateQuiz,
  openingMoment,
  quizOf,
  replyLineOf,
  toneOf,
  turnOf,
} from "@/game/moments.js";
import { describePuzzleBoard, markMove, startPuzzle } from "@/game/puzzle.js";
import { compareMaterial } from "@/game/material.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { navigate } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { usePuzzle } from "@/hooks/usePuzzle.js";
import { readLearned, saveFinished, saveLearned } from "@/games/saved.js";
import { useText } from "@/hooks/useText.js";
import { countUse } from "@/usage.js";
import { describeAdvice, describeHeadline, moveName, slipBehindSuccess } from "@/text/describe.js";
import { describeCard, describePrompt } from "@/text/describe-card.js";

const STEP_MS = 1000;
const prefersStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const mainPosition = (game, { story }) => (story.turn === null ? game.positions.length - 1 : story.turn + 1);
const showMain = (game, analysis) => ({ mode: "game", selected: null, position: mainPosition(game, analysis) });
const showMoment = ({ ply, isTurn }) => ({ mode: "game", selected: isTurn ? null : ply, position: ply + 1 });
const isYourMove = (game, ply) => (ply % 2 === 0) === (game.side === "white");

function objectionTo(game, view) {
  if (view.mode === "line") {
    const { kind, start, fen, moves } = view.line;
    return kind === "best" && isYourMove(game, start) ? findObjection(start, fen, moves[0], moves[1]?.san) : null;
  }
  const { attempt, quiz, step, fen } = view;
  return view.mode === "try" && attempt?.isGood && !quiz.isMate && (!attempt.isOnLine || quiz.line.length === 1)
    ? findObjection(quiz.ply + step * 2, fen, attempt.move, attempt.reply ?? expectedReply(quiz))
    : null;
}

function describeOnward({ t }, insight, next) {
  if (insight) {
    return { action: "nextInsight", label: t("nextInsight", { number: moveNumber(insight.ply) }), isMain: true };
  }
  return next && { action: "nextGame", label: t("nextGame"), isMain: true };
}

const canContinueFrom = ({ mode, attempt, quiz }) =>
  mode === "try" &&
  Boolean(attempt?.isGood) &&
  !quiz.isMate &&
  !attempt.move.san.endsWith("#") &&
  (!attempt.isOnLine || quiz.line.length === 1);

const expectedReply = ({ wins }) => wins?.bestMoves?.[1];

const showQuiz = (view, quiz) => ({ ...view, mode: "try", ...startPuzzle(quiz) });
const showLine = (view, line) => ({ ...view, mode: "line", line, step: prefersStillness() ? line.moves.length : 0 });

function openingView(game, analysis, isFromCard, focus) {
  const focused = focus === null ? null : analysis.moments.find(({ ply }) => ply === focus);
  const moment = focused ?? (isFromCard ? openingMoment(analysis) : null);
  if (!moment) return showMain(game, analysis);
  const view = showMoment(moment);
  return analysis.hook?.kind === "missedMate" && analysis.hook.ply === moment.ply
    ? showQuiz(view, mateQuiz(game, moment.ply))
    : view;
}

export function GameView({ game, analysis, line, isFromCard, focus = null }) {
  const text = useText();
  const [engine] = useState(() => createBrowserEngine());
  const [chosenView, setView] = useState(null);
  const [pointed, setPointed] = useState(null);
  const [revealed, setRevealed] = useState(() => new Set());
  const [learned, setLearned] = useState(() => new Set(readLearned(game)));
  const view = chosenView ?? openingView(game, analysis, isFromCard, focus);
  const story = useRef(null);
  const next = useNextGame(game);
  const { moments, chances } = analysis;

  useEffect(() => () => engine.stop(), [engine]);

  const headline = describeHeadline(text, game, analysis);
  usePageTitle(headline);

  const isPlayingLine = view.mode === "line" && !view.isWalked && view.step < view.line.moves.length;
  useEffect(() => {
    if (!isPlayingLine) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.mode === "line" ? { ...current, step: current.step + 1 } : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isPlayingLine, view.step]);

  const moment = view.selected === null ? turnOf(analysis) : moments.find(({ ply }) => ply === view.selected);
  const quiz = quizOf(game, analysis, moment);
  const reply = moment && replyLineOf(game, analysis, moment);

  function select(next) {
    if (next) countUse("selectMoment");
    setView(next ? showMoment(next) : showMain(game, analysis));
    const { top, bottom } = story.current.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) {
      story.current.scrollIntoView({ block: "start", behavior: prefersStillness() ? "auto" : "smooth" });
    }
  }

  function scrub(position) {
    countUse("stepThrough");
    const here = moments.find(({ ply }) => ply === position - 1);
    setView({ mode: "game", selected: here ? showMoment(here).selected : view.selected, position });
  }

  function reveal() {
    const known = new Set(learned).add(insightKeyOf(moment));
    setLearned(known);
    saveLearned(game, [...known]);
    if (moment) setRevealed((before) => new Set(before).add(moment.ply));
  }
  const puzzle = usePuzzle({ engine, game, view, setView, isActive: view.mode === "try", onSolved: reveal });

  async function showBest() {
    countUse("showBetter");
    reveal();
    if (moment) return setView(showLine(view, bestLineOf(game, analysis, moment)));
    const line = await askForLine(engine, game, analysis, quiz);
    setView((current) => (current === chosenView ? showLine(view, line) : current));
  }

  const insight = nextInsight(game, analysis, new Set(learned).add(insightKeyOf(moment)));
  const isFinished = isAllLearned(game, analysis, learned);
  useEffect(() => {
    if (isFinished) saveFinished(game);
  }, [isFinished, game]);

  const objection = useMemo(() => objectionTo(game, view), [game, view]);

  async function showNext() {
    countUse("showNext");
    const { quiz: asked, step, fen, attempt } = view;
    try {
      const line = await continueFrom(engine, { start: asked.ply + step * 2, fen, move: attempt.move });
      const shown = showLine(view, line);
      setView((current) => (current === chosenView ? { ...shown, step: Math.max(1, shown.step) } : current));
    } catch (err) {
      console.error("Couldn't go on from that move", err);
    }
  }

  async function showWhatIf() {
    countUse("showWhatIf");
    try {
      const line = await answerObjection(engine, objection);
      setView((current) => (current === chosenView ? showLine(view, line) : current));
    } catch (err) {
      console.error("Couldn't answer that move", err);
    }
  }

  const shownPosition = view.mode === "line" ? view.line.start : view.mode === "try" ? view.quiz.ply : view.position;
  const isRevealed = !quiz || revealed.has(moment?.ply);
  const board = describeBoard(game, view, moment, isRevealed);
  const chance = chanceShown(view, chances);
  const material = compareMaterial(board.fen, game.side);
  const clocks = clocksAt(game, shownPosition);
  const actions = {
    startQuiz: () => setView(showQuiz(view, quiz)),
    showBest,
    showNext,
    showWhatIf,
    showReply: () => {
      countUse("showReply");
      setView(showLine(view, reply));
    },
    showAnswer: () => {
      reveal();
      puzzle.showAnswer();
    },
    takeBack: puzzle.takeBack,
    startAgain: puzzle.startAgain,
    backToMoment: () => setView(moment ? showMoment(moment) : showMain(game, analysis)),
    backToMain: () => select(null),
    nextInsight: () => {
      countUse("nextInsight");
      select(insight);
    },
    nextGame: () => {
      countUse("nextGame");
      navigate(next.address);
    },
  };
  const isBoardOnText = view.mode !== "game" || board.momentPly !== null;
  const isElsewhere = view.mode === "game" && moment !== null && board.momentPly === null;
  const card = describeCard(text, game, analysis, {
    view,
    moment,
    quiz,
    reply,
    isRevealed,
    objection,
    canContinue: canContinueFrom(view),
    isElsewhere,
    onward: analysis.phase === "complete" ? describeOnward(text, insight, next) : null,
  });
  const walk =
    view.mode === "line"
      ? {
          position: view.step,
          last: view.line.moves.length,
          onMove: (step) => setView({ ...view, step, isWalked: true }),
        }
      : { position: shownPosition, last: game.positions.length - 1, onMove: scrub };
  const slip = slipBehindSuccess(game, analysis);

  const stepThrough = useEffectEvent((event) => {
    const isTyping = event.target.closest("input, textarea, select");
    const isSolving = view.mode === "try" && !view.attempt?.isGood;
    if (isTyping || isSolving || event.altKey || event.ctrlKey || event.metaKey) return;
    const { position, last, onMove } = walk;
    const steps = { ArrowLeft: position - 1, ArrowRight: position + 1, Home: 0, End: last };
    if (!(event.key in steps)) return;
    event.preventDefault();
    onMove(Math.max(0, Math.min(last, steps[event.key])));
  });

  useEffect(() => {
    const onKeyDown = (event) => stepThrough(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <PointerContext value={isBoardOnText ? setPointed : null}>
      <GameFrame
        story={
          <>
            <div className="game__top">
              {line}
              {next && <NextGameLink next={next} />}
            </div>
            <h1>{headline}</h1>
            <div className="game__card" ref={story}>
              <Card {...card} isAboutChances={view.mode === "game" && !isPlain(analysis)} actions={actions}>
                {view.mode === "game" && view.selected === null && (
                  <section className="advice">
                    <h3>{text.t("nextTime")}</h3>
                    <p>{describeAdvice(text, game, analysis)}</p>
                    {slip && (
                      <button type="button" className="link-button" onClick={() => select(slip)}>
                        {text.t("seeMove", { number: moveNumber(slip.ply) })}
                      </button>
                    )}
                  </section>
                )}
                {view.mode === "game" && (
                  <Feedback
                    key={view.selected ?? "story"}
                    game={game}
                    ply={view.selected ?? analysis.story.turn}
                    kind={moment?.reason.kind ?? analysis.story.kind}
                    sentence={[card.heading, ...card.sentences].join(" ")}
                  />
                )}
              </Card>
            </div>
          </>
        }
        board={
          <>
            <PlayerRow
              {...game.players.opponent}
              fallback={text.t("opponentFallback")}
              clock={clocks.theirs}
              ahead={material.theirs}
            />
            <Position chance={chance}>
              <Board
                {...board}
                hasLabels
                site={game.site}
                pointed={isBoardOnText ? pointed : null}
                isFlipped={game.side === "black"}
                label={
                  shownPosition === 0
                    ? text.t("start")
                    : text.t("afterMove", { move: moveName(game, shownPosition - 1) })
                }
                onPick={puzzle.pick}
                canDrag={puzzle.canDrag}
                prompt={view.mode === "try" ? describePrompt(text, view) : null}
              />
            </Position>
            <PlayerRow
              {...game.players.you}
              fallback={text.t("youFallback")}
              clock={clocks.yours}
              ahead={material.yours}
            />
            <StepButtons {...walk} />
          </>
        }
        chart={
          <Chart game={game} analysis={analysis} position={shownPosition} onMove={scrub} isPlain={isPlain(analysis)} />
        }
      >
        <Moments
          game={game}
          analysis={analysis}
          selected={view.mode === "game" ? board.momentPly : null}
          revealed={revealed}
          onSelect={select}
        />
        <TimeBars game={game} turn={analysis.story.turn} onMove={scrub} />
        <Compared game={game} accuracy={analysis.accuracy} />
        <MoveList game={game} analysis={analysis} position={shownPosition} onMove={scrub} />
        <NextGame next={next} />
      </GameFrame>
    </PointerContext>
  );
}

function describeBoard(game, view, moment, isRevealed) {
  if (view.mode === "line") return describeLine(view);
  if (view.mode === "try") return describePuzzleBoard(view);
  const { position } = view;
  const last = game.moves[position - 1];
  const isMoment = moment?.ply === position - 1;
  const tone = isMoment && !isFair(moment) ? toneOf(moment) : "on";
  const isAnswer = moment && !moment.mine !== moment.reason.kind.startsWith("misses");
  const arrow = isMoment && (isRevealed || !isAnswer) && arrowOf(game, moment);
  return {
    fen: game.positions[position],
    marks: last ? markMove(last.uci, tone) : {},
    arrows: arrow ? [arrow] : [],
    momentPly: isMoment ? moment.ply : null,
  };
}

function describeLine({ line, step }) {
  const move = line.moves[step - 1];
  return { fen: move?.fen ?? line.fen, marks: move ? markMove(move.uci, line.tone) : {} };
}

function chanceShown({ mode, position, line, quiz, attempt }, chances) {
  if (mode === "line") return line.chance;
  if (mode === "try") return attempt?.chance ?? chances[quiz.ply];
  return chances[position];
}

function clocksAt(game, position) {
  const clockOf = (mine) => {
    const last = game.moves.findLast((move) => move.ply < position && move.mine === mine);
    return last ? last.clock : (game.timeControl?.initial ?? null);
  };
  return { yours: clockOf(true), theirs: clockOf(false) };
}
