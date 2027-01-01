import { useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { moveNumber } from "@insights/board.js";
import { Arrow } from "@/components/Arrow.jsx";
import { Card } from "@/components/Card.jsx";
import { Chart, TimeBars } from "@/components/Chart.jsx";
import { Compared } from "@/components/Compared.jsx";
import { Moments } from "@/components/Moments.jsx";
import { MoveList } from "@/components/MoveList.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { NextGame, NextGameLink, useNextGame } from "@/components/NextGame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { StepButtons } from "@/components/StepButtons.jsx";
import { Feedback } from "@/components/Feedback.jsx";
import { isFromKeyboard } from "@/double-press.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { answerObjection, askForLine, bestLineOf, continueFrom, replyLineOf } from "@/game/lines.js";
import { compareMaterial } from "@/game/material.js";
import { isAdviceKnown, isPlain, slipBehindSuccess, turnOf } from "@/game/moments.js";
import { openOnBestMove } from "@/game/best-moves.js";
import { playedAt, verdictOf } from "@/game/played-move.js";
import { canContinueFrom } from "@/game/puzzle.js";
import { insightKeyOf, quizOf } from "@/game/quiz.js";
import {
  chanceShown,
  clocksAt,
  describeBoard,
  isSameView,
  objectionTo,
  openingView,
  positionShown,
  showLine,
  showMain,
  showMoment,
  showQuiz,
} from "@/game/view.js";
import { useAsking } from "@/hooks/useAsking.js";
import { startLine, useLinePlayback } from "@/hooks/useLinePlayback.js";
import { useWhatIf } from "@/hooks/useWhatIf.js";
import { backToGame, pathOf, walkTo } from "@/game/what-if.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { navigate } from "@/hooks/useLocation.js";
import { usePlayedMoves } from "@/hooks/usePlayedMoves.js";
import { useNextInsight } from "@/hooks/useNextInsight.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { usePuzzle } from "@/hooks/usePuzzle.js";
import { useShowBoard } from "@/hooks/useShowBoard.js";
import { readLearned, saveFinished, saveLearned } from "@/storage/saved.js";
import { useText } from "@/hooks/useText.js";
import { countUse } from "@/usage/usage.js";
import { describeAdvice, describeHeadline, moveName, nameMove } from "@/text/describe.js";
import { localeOf } from "@/text/index.js";
import { describeCard, describeOnward, describePrompt } from "@/text/describe-card.js";

const SAMPLE_DAY = new Date(2026, 11, 4);
const readSample = () => JSON.parse(localStorage.getItem("sample") ?? "{}");

function LikeThis({ kind }) {
  const { t, code } = useText();
  const dayOf = (month) => SAMPLE_DAY.toLocaleDateString(localeOf(code), { day: "numeric", month });
  return (
    <section className="like-this">
      <h3>{t(kind)}</h3>
      <p>{t(`${kind}Why`, { date: dayOf("long") })}</p>
      <button type="button" className="button button--small">
        <span>{kind === "again" ? t("againReplay") : t("likeThisGame", { date: dayOf("short") })}</span>
        <Arrow />
      </button>
    </section>
  );
}

function nameBoard({ t }, game, view, position) {
  const last = pathOf(view)[view.step - 1];
  if (last) return t("afterMove", { move: nameMove(position + view.step - 1, last.san) });
  return position === 0 ? t("start") : t("afterMove", { move: moveName(game, position - 1) });
}

export function GameView({ game, analysis: given, line, isFromCard, focus = null, onTryAgain }) {
  const text = useText();
  const analysis = useMemo(() => openOnBestMove(game, given), [game, given]);
  const hint = useId();
  const [engine] = useState(() => createRememberingEngine(createBrowserEngine()));
  const [chosenView, setView] = useState(null);
  const [pointed, setPointed] = useState(null);
  const [revealed, setRevealed] = useState(() => new Set());
  const [learned, setLearned] = useState(() => new Set(readLearned(game)));
  const { moments, chances } = analysis;
  const view = chosenView ?? openingView(game, analysis, { isFromCard, focus });
  const isOrdinary = view.selected !== null && !moments.some(({ ply }) => ply === view.selected);
  const explainedMoves = usePlayedMoves({ engine, game, ply: isOrdinary ? view.selected : null, moments });
  const explainedMove = explainedMoves.get(view.selected);
  const played = useMemo(
    () => (isOrdinary ? playedAt(game, analysis, view.selected, explainedMove) : null),
    [isOrdinary, game, analysis, view.selected, explainedMove],
  );
  const { ask, forget, isAsking, failure } = useAsking(chosenView);
  const { boardArea, card: cardArea, showBoard, showBoardOrCard, showBoardAndAnswer, focusBoard } = useShowBoard();
  const next = useNextGame(game);

  useEffect(() => () => engine.stop(), [engine]);

  const headline = describeHeadline(text, game, analysis);
  usePageTitle(headline);

  useLinePlayback(view.mode === "line" ? view : null, setView);
  const whatIf = useWhatIf({
    engine,
    game,
    view,
    setView,
    onTry() {
      forget();
      showBoardAndAnswer();
    },
  });

  const turn = turnOf(analysis);
  const slipPlayed = played?.reason && verdictOf(played) === "slip" ? played : null;
  const moment = isOrdinary
    ? slipPlayed
    : view.selected === null
      ? turn
      : (moments.find(({ ply }) => ply === view.selected) ?? null);
  const quiz = isOrdinary && !slipPlayed ? null : quizOf(game, analysis, moment);
  const reply = moment && replyLineOf(game, analysis, moment);

  function select(next) {
    if (next) countUse("selectMoment");
    setView(next ? showMoment(next) : showMain(game, analysis));
    showBoardOrCard();
  }

  function scrub(position) {
    countUse("stepThrough");
    const here = moments.find(({ ply }) => ply === position - 1);
    const selected = here ? showMoment(here).selected : position > 0 ? position - 1 : null;
    setView({ mode: "game", selected, position });
  }

  function reveal() {
    const known = new Set(learned).add(insightKeyOf(moment));
    setLearned(known);
    saveLearned(game, [...known]);
    if (moment) setRevealed((before) => new Set(before).add(moment.ply));
  }
  const puzzle = usePuzzle({ engine, game, view, setView, isActive: view.mode === "try", onSolved: reveal });

  const askAndShow = (action, question, step) =>
    ask(action, question, (line) =>
      setView((current) => (isSameView(current, chosenView) ? showLine(view, startLine(line, step)) : current)),
    );

  function showBest() {
    countUse("showBetter");
    showBoard();
    reveal();
    const step = (view.mode === "try" ? view : view.tried)?.step ?? 0;
    if (moment) return setView(showLine(view, startLine(bestLineOf(game, analysis, moment, step))));
    askAndShow("showBest", () => askForLine(engine, game, analysis, quiz));
  }

  const { insight, isFinished } = useNextInsight(game, analysis, { moment, learned });
  useEffect(() => {
    if (isFinished) saveFinished(game);
  }, [isFinished, game]);

  const objection = useMemo(() => objectionTo(game, view), [game, view]);

  function showNext() {
    countUse("showNext");
    showBoard();
    askAndShow("showNext", () => continueFrom(engine, view), 1);
  }

  function showWhatIf() {
    countUse("showWhatIf");
    showBoard();
    askAndShow("showWhatIf", () => answerObjection(engine, objection));
  }

  const shownPosition = positionShown(view);
  const isRevealed = !quiz || revealed.has(moment?.ply);
  const board = describeBoard(game, view, moment, isRevealed);
  const actions = {
    startQuiz: () => {
      showBoard();
      setView(showQuiz(view, quiz));
    },
    showBest,
    showNext,
    showWhatIf,
    askAgain: whatIf.askAgain,
    playOn: () => {
      showBoard();
      whatIf.playOn();
    },
    showReply: () => {
      countUse("showReply");
      showBoard();
      setView(showLine(view, startLine(reply)));
    },
    showAnswer: () => {
      showBoard();
      reveal();
      puzzle.showAnswer();
    },
    checkAgain: puzzle.checkAgain,
    takeBack: puzzle.takeBack,
    startAgain: puzzle.startAgain,
    backToMoment: () => setView(moment ? showMoment(moment) : showMain(game, analysis)),
    backToYourMove: () => {
      showBoard();
      setView(view.tried);
    },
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
  const isTakingBack = Boolean(view.picked) && view.leftAt !== undefined;
  const isElsewhere =
    view.mode === "game" && !isOrdinary && !isTakingBack && moment !== null && board.momentPly === null;
  const isExplaining = view.mode === "game" && !failure;
  const card = describeCard(text, game, analysis, {
    view,
    moment,
    quiz,
    reply,
    isRevealed,
    objection,
    canContinue: view.mode === "try" && canContinueFrom(view),
    isElsewhere,
    isOrdinary,
    played,
    turn,
    failure,
    onward: analysis.phase === "complete" ? describeOnward(text, insight, next) : null,
  });
  const [sample] = useState(readSample);
  const isOnStory = view.mode === "game" && view.selected === null && !failure;
  const [firstSentence, ...otherSentences] = card.sentences;
  const sentences =
    sample.level && isOnStory ? [firstSentence, text.t(...sample.level), ...otherSentences] : card.sentences;
  const walk =
    view.mode === "line"
      ? {
          position: view.step,
          last: view.line.moves.length,
          onMove: (step) => setView({ ...view, step, picked: null, isWalked: true }),
        }
      : view.mode === "whatIf"
        ? {
            position: view.step,
            last: pathOf(view).length,
            onMove: (step) => setView(walkTo(view, step)),
          }
        : { position: shownPosition, last: game.positions.length - 1, onMove: scrub };
  const hasAdvice = isAdviceKnown(game, analysis);
  const isAdviceComing = !hasAdvice && analysis.phase === "explaining";
  const slip = hasAdvice ? slipBehindSuccess(game, analysis) : null;
  const isLineOver = view.mode === "line" && (view.isWalked || view.step === view.line.moves.length);
  const isHintShown = view.mode === "game" || isLineOver;

  const explained = view.selected ?? "story";
  const [asked, setAsked] = useState([]);
  const isTimeToAsk = !isOrdinary && (view.selected !== null || !isAdviceComing);
  if (isTimeToAsk && !asked.includes(explained)) setAsked([...asked, explained]);

  function leaveTry(event) {
    if (isFromKeyboard(event)) focusBoard();
    setView(backToGame(view));
  }

  const stepThrough = useEffectEvent((event) => {
    if (event.defaultPrevented) return;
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
    <PointerContext value={isBoardOnText ? { point: setPointed, pointed, showBoard } : null}>
      <GameFrame
        boardRef={boardArea}
        story={
          <>
            <div className="game__top">
              {line}
              {next && <NextGameLink next={next} />}
            </div>
            <h1>{headline}</h1>
            <div className="game__card" ref={cardArea}>
              <Card
                {...card}
                sentences={sentences}
                isWaiting={card.isWaiting || isAsking}
                isAboutChances={["game", "whatIf"].includes(view.mode) && !isPlain(analysis)}
                actions={actions}
                onPress={forget}
              >
                {sample.like && isOnStory && <LikeThis kind={sample.like} />}
                {isExplaining && view.selected === null && (hasAdvice || isAdviceComing) && (
                  <section className="advice">
                    <h3>{text.t("nextTime")}</h3>
                    <p>{hasAdvice ? describeAdvice(text, game, analysis) : text.t("checkingOtherMoves")}</p>
                    {slip && (
                      <button type="button" className="button button--small" onClick={() => select(slip)}>
                        <span>{text.t("goToMove", { number: moveNumber(slip.ply) })}</span>
                        <Arrow />
                      </button>
                    )}
                  </section>
                )}
                {asked.map((part) => (
                  <div key={part} className="card__foot" hidden={!isExplaining || part !== explained}>
                    <Feedback
                      game={game}
                      ply={part === "story" ? analysis.story.turn : part}
                      kind={moment?.reason.kind ?? analysis.story.kind}
                      sentence={[card.heading, ...card.sentences].join(" ")}
                    />
                  </div>
                ))}
              </Card>
            </div>
          </>
        }
        board={
          <>
            <PlayedBoard
              {...board}
              game={game}
              chance={chanceShown(view, chances)}
              clocks={view.mode === "whatIf" ? {} : clocksAt(game, shownPosition)}
              material={compareMaterial(board.fen, game.side)}
              pointed={isBoardOnText ? pointed?.square : null}
              label={nameBoard(text, game, view, shownPosition)}
              describedBy={isHintShown ? hint : undefined}
              onPick={puzzle.pick ?? whatIf.pick}
              canScroll={view.mode !== "try"}
              canDrag={(square) => puzzle.canDrag(square) || whatIf.canDrag(square)}
              prompt={view.mode === "try" && !view.isShown ? describePrompt(text, view) : null}
            />
            <StepButtons {...walk}>
              <p id={hint} className="steps__words" style={{ visibility: isHintShown ? "visible" : "hidden" }}>
                <b>{text.t("whatIfTitle")}</b>
                <span>{text.t("whatIfHint")}</span>
              </p>
              {view.mode === "whatIf" && (
                <PassingButton className="button button--small" onClick={leaveTry}>
                  {text.t("whatIfBack")}
                </PassingButton>
              )}
            </StepButtons>
          </>
        }
        chart={
          <Chart
            game={game}
            analysis={analysis}
            position={shownPosition}
            onMove={scrub}
            onRelease={showBoard}
            isPlain={isPlain(analysis)}
          />
        }
      >
        <Moments
          game={game}
          analysis={analysis}
          selected={view.mode === "game" ? board.momentPly : null}
          revealed={revealed}
          onSelect={select}
          onTryAgain={onTryAgain}
        />
        <TimeBars game={game} turn={analysis.story.turn} onMove={scrub} onRelease={showBoard} />
        <Compared game={game} accuracy={analysis.accuracy} />
        <MoveList
          game={game}
          analysis={analysis}
          position={shownPosition}
          onMove={(position) => {
            scrub(position);
            showBoard();
          }}
        />
        <NextGame game={game} next={next} />
      </GameFrame>
    </PointerContext>
  );
}
