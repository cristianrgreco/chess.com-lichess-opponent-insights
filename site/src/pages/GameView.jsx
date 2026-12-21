import { useEffect, useEffectEvent, useRef, useState } from "react";
import { moveNumber } from "@insights/board.js";
import { Board } from "@/components/Board.jsx";
import { Card } from "@/components/Card.jsx";
import { Chart } from "@/components/Chart.jsx";
import { Compared } from "@/components/Compared.jsx";
import { Moments } from "@/components/Moments.jsx";
import { MoveList } from "@/components/MoveList.jsx";
import { NextGame } from "@/components/NextGame.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { StepButtons } from "@/components/StepButtons.jsx";
import { Feedback } from "@/components/Feedback.jsx";
import { IS_TRIAL } from "@/config.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import {
  arrowOf,
  askForLine,
  bestLineOf,
  isFair,
  isPlain,
  isPlayedOut,
  isYourPiece,
  judge,
  judgeOnLine,
  mateQuiz,
  movesFrom,
  openingMoment,
  playAnswer,
  quizOf,
  replyLineOf,
  toneOf,
  turnOf,
} from "@/game/moments.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import { describeAdvice, describeHeadline, moveName, slipBehindSuccess } from "@/text/describe.js";
import { describeCard } from "@/text/describe-card.js";

const STEP_MS = 1000;
const prefersStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const mainPosition = (game, { story }) => (story.turn === null ? game.positions.length - 1 : story.turn + 1);
const showMain = (game, analysis) => ({ mode: "game", selected: null, position: mainPosition(game, analysis) });
const showMoment = ({ ply, isTurn }) => ({ mode: "game", selected: isTurn ? null : ply, position: ply + 1 });
const showQuiz = (view, quiz) => ({
  ...view,
  mode: "try",
  quiz,
  step: 0,
  fen: quiz.fen,
  answer: null,
  picked: null,
  attempt: null,
  isShown: false,
});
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

export function GameView({ game, analysis, isFromCard, focus = null }) {
  const text = useText();
  const [engine] = useState(() => createBrowserEngine());
  const [chosenView, setView] = useState(null);
  const [pointed, setPointed] = useState(null);
  const [revealed, setRevealed] = useState(() => new Set());
  const view = chosenView ?? openingView(game, analysis, isFromCard, focus);
  const boardColumn = useRef(null);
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

  const isAnswering = view.mode === "try" && Boolean(view.attempt?.isOnLine) && !isPlayedOut(view);
  useEffect(() => {
    if (!isAnswering) return undefined;
    const timer = setTimeout(
      () => setView((current) => (current?.attempt?.isOnLine ? playAnswer(current) : current)),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [isAnswering, view.step]);

  const moment = view.selected === null ? turnOf(analysis) : moments.find(({ ply }) => ply === view.selected);
  const quiz = quizOf(game, analysis, moment);
  const reply = moment && replyLineOf(game, analysis, moment);

  function select(next) {
    setView(next ? showMoment(next) : showMain(game, analysis));
    const { top } = boardColumn.current.getBoundingClientRect();
    if (top < 0) boardColumn.current.scrollIntoView({ behavior: prefersStillness() ? "auto" : "smooth" });
  }

  function scrub(position) {
    const here = moments.find(({ ply }) => ply === position - 1);
    setView({ mode: "game", selected: here ? showMoment(here).selected : view.selected, position });
  }

  function pick(square) {
    if (view.mode !== "try" || view.attempt) return;
    const { fen } = view;
    const move = view.picked && movesFrom(fen, view.picked).find(({ to }) => to === square);
    if (move) return attempt(move);
    const isNewPiece = isYourPiece(fen, square) && square !== view.picked;
    setView({ ...view, picked: isNewPiece ? square : null });
  }

  async function attempt(move) {
    const settle = (result) =>
      setView((current) => (current?.attempt?.move === move ? { ...current, attempt: { move, ...result } } : current));
    const onLine = judgeOnLine(view, move);
    setView({
      ...view,
      picked: null,
      attempt: onLine ? { move, status: "judged", ...onLine } : { move, status: "checking" },
    });
    if (onLine) return isPlayedOut(view) && reveal();
    try {
      const verdict = await judge(engine, game, view.quiz, move);
      if (verdict.isGood) reveal();
      settle({ status: "judged", ...verdict });
    } catch (err) {
      console.error("Couldn't judge the move", err);
      settle({ status: "failed" });
    }
  }

  const reveal = () => moment && setRevealed((known) => new Set(known).add(moment.ply));

  async function showBest() {
    reveal();
    if (moment) return setView(showLine(view, bestLineOf(game, analysis, moment)));
    const line = await askForLine(engine, game, analysis, quiz);
    setView((current) => (current === chosenView ? showLine(view, line) : current));
  }

  const shownPosition = view.mode === "line" ? view.line.start : view.mode === "try" ? view.quiz.ply : view.position;
  const isRevealed = !quiz || revealed.has(moment?.ply);
  const board = describeBoard(game, view, moment, isRevealed);
  const chance = chanceShown(view, chances);
  const clocks = clocksAt(game, shownPosition);
  const actions = {
    startQuiz: () => setView(showQuiz(view, quiz)),
    showBest,
    showReply: () => setView(showLine(view, reply)),
    showAnswer: () => {
      reveal();
      setView({ ...view, isShown: true, picked: null });
    },
    takeBack: () => setView({ ...view, picked: null, attempt: null }),
    startAgain: () => setView(showQuiz(view, view.quiz)),
    backToMoment: () => setView(moment ? showMoment(moment) : showMain(game, analysis)),
    backToMain: () => select(null),
  };
  const isBoardOnText = view.mode !== "game" || board.momentPly !== null;
  const isElsewhere = view.mode === "game" && moment !== null && board.momentPly === null;
  const card = describeCard(text, game, analysis, { view, moment, quiz, reply, isRevealed, isElsewhere });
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
      <div className="game">
        <div className="game__story">
          <h1>{headline}</h1>
          <Card {...card} isAboutChances={view.mode === "game" && !isPlain(analysis)} actions={actions}>
            {IS_TRIAL && view.mode === "game" && (
              <Feedback
                key={view.selected ?? "story"}
                game={game}
                ply={view.selected ?? analysis.story.turn}
                kind={moment?.reason.kind ?? analysis.story.kind}
                sentence={[card.heading, ...card.sentences].join(" ")}
              />
            )}
          </Card>
          <section className="advice">
            <h2>{text.t("nextTime")}</h2>
            <p>{describeAdvice(text, game, analysis)}</p>
            {slip && (
              <button type="button" className="link-button" onClick={() => select(slip)}>
                {text.t("seeMove", { number: moveNumber(slip.ply) })}
              </button>
            )}
          </section>
          <Chart game={game} analysis={analysis} position={shownPosition} onMove={scrub} isPlain={isPlain(analysis)} />
          <Moments
            game={game}
            analysis={analysis}
            selected={view.mode === "game" ? board.momentPly : null}
            revealed={revealed}
            onSelect={select}
          />
          <NextGame game={game} />
          <MoveList game={game} analysis={analysis} position={shownPosition} onMove={scrub} />
          <Compared game={game} accuracy={analysis.accuracy} />
        </div>
        <div className="game__board-column">
          <div className="game__board" ref={boardColumn}>
            <PlayerRow {...game.players.opponent} fallback={text.t("opponentFallback")} clock={clocks.theirs} />
            <div className="game__position">
              <div className="chance-bar" aria-hidden="true">
                <div style={{ height: `${chance}%` }} />
              </div>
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
                onPick={view.mode === "try" ? pick : null}
                canDrag={(square) => view.mode === "try" && !view.attempt && isYourPiece(view.fen, square)}
              />
            </div>
            <PlayerRow {...game.players.you} fallback={text.t("youFallback")} clock={clocks.yours} />
            <StepButtons {...walk} />
          </div>
        </div>
      </div>
    </PointerContext>
  );
}

function describeBoard(game, view, moment, isRevealed) {
  if (view.mode === "line") return describeLine(view);
  if (view.mode === "try") return describeAttempt(view);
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

function describeAttempt({ fen, answer, picked, attempt }) {
  if (!attempt) {
    const targets = picked ? movesFrom(fen, picked).map(({ to }) => to) : [];
    return { fen, marks: { ...(answer && markMove(answer.uci, "on")), ...(picked && { [picked]: "on" }) }, targets };
  }
  const { move, status, isGood, replyUci } = attempt;
  const tone = status === "judged" ? (isGood ? "good" : "bad") : "on";
  return {
    fen: move.fen,
    marks: markMove(move.uci, tone),
    arrows: replyUci && !isGood ? [{ uci: replyUci, tone: "bad" }] : [],
  };
}

const markMove = (uci, tone) => ({ [uci.slice(0, 2)]: tone, [uci.slice(2, 4)]: tone });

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
