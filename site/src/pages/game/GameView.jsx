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
import { answerObjection, askForLine, bestLineOf, continueFrom, replyLineOf } from "@/game/lines.js";
import { compareMaterial } from "@/game/material.js";
import { isPlain, slipBehindSuccess, turnOf } from "@/game/moments.js";
import { canContinueFrom } from "@/game/puzzle.js";
import { insightKeyOf, isAllLearned, nextInsight, quizOf } from "@/game/quiz.js";
import {
  chanceShown,
  clocksAt,
  describeBoard,
  objectionTo,
  openingView,
  positionShown,
  showLine,
  showMain,
  showMoment,
  showQuiz,
} from "@/game/view.js";
import { startLine, useLinePlayback } from "@/hooks/useLinePlayback.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { navigate } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { usePuzzle } from "@/hooks/usePuzzle.js";
import { readLearned, saveFinished, saveLearned } from "@/storage/saved.js";
import { useText } from "@/hooks/useText.js";
import { countUse } from "@/usage/usage.js";
import { prefersStillness } from "@/motion.js";
import { describeAdvice, describeHeadline, moveName } from "@/text/describe.js";
import { describeCard, describeOnward, describePrompt } from "@/text/describe-card.js";

export function GameView({ game, analysis, line, isFromCard, focus = null }) {
  const text = useText();
  const [engine] = useState(() => createBrowserEngine());
  const [chosenView, setView] = useState(null);
  const [pointed, setPointed] = useState(null);
  const [revealed, setRevealed] = useState(() => new Set());
  const [learned, setLearned] = useState(() => new Set(readLearned(game)));
  const view = chosenView ?? openingView(game, analysis, { isFromCard, focus });
  const story = useRef(null);
  const next = useNextGame(game);
  const { moments, chances } = analysis;

  useEffect(() => () => engine.stop(), [engine]);

  const headline = describeHeadline(text, game, analysis);
  usePageTitle(headline);

  useLinePlayback(view.mode === "line" ? view : null, setView);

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
    if (moment) return setView(showLine(view, startLine(bestLineOf(game, analysis, moment))));
    const line = await askForLine(engine, game, analysis, quiz);
    setView((current) => (current === chosenView ? showLine(view, startLine(line)) : current));
  }

  const insight = nextInsight(game, analysis, new Set(learned).add(insightKeyOf(moment)));
  const isFinished = isAllLearned(game, analysis, learned);
  useEffect(() => {
    if (isFinished) saveFinished(game);
  }, [isFinished, game]);

  const objection = useMemo(() => objectionTo(game, view), [game, view]);

  async function showNext() {
    countUse("showNext");
    try {
      const line = await continueFrom(engine, view);
      setView((current) => (current === chosenView ? showLine(view, startLine(line, 1)) : current));
    } catch (err) {
      console.error("Couldn't go on from that move", err);
    }
  }

  async function showWhatIf() {
    countUse("showWhatIf");
    try {
      const line = await answerObjection(engine, objection);
      setView((current) => (current === chosenView ? showLine(view, startLine(line)) : current));
    } catch (err) {
      console.error("Couldn't answer that move", err);
    }
  }

  const shownPosition = positionShown(view);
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
      setView(showLine(view, startLine(reply)));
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
    canContinue: view.mode === "try" && canContinueFrom(view),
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
