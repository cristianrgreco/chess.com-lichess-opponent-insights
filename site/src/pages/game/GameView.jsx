import { useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { moveNumber } from "@insights/board.js";
import { Arrow } from "@/components/Arrow.jsx";
import { Card } from "@/components/Card.jsx";
import { Chart, TimeBars } from "@/components/Chart.jsx";
import { Compared } from "@/components/Compared.jsx";
import { Moments } from "@/components/Moments.jsx";
import { MoveList } from "@/components/MoveList.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { NextGame, NextGameLink, useNextGame } from "@/components/NextGame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { SinceReplayed } from "@/components/SinceReplayed.jsx";
import { StepButtons } from "@/components/StepButtons.jsx";
import { Feedback } from "@/components/Feedback.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { answerObjection, askForLine, bestLineOf, replyLineOf } from "@/game/lines.js";
import { compareMaterial } from "@/game/material.js";
import { isAdviceKnown, isPlain, slipBehindSuccess, turnOf } from "@/game/moments.js";
import { playedAt, verdictOf } from "@/game/played-move.js";
import { insightKeyOf, questionAt, quizOf } from "@/game/quiz.js";
import {
  chanceShown,
  clocksAt,
  describeBoard,
  isSameView,
  keepSentence,
  objectionTo,
  openingView,
  positionShown,
  showLine,
  showMain,
  showMoment,
} from "@/game/view.js";
import { useAsking } from "@/hooks/useAsking.js";
import { useCountOnce } from "@/hooks/useCountOnce.js";
import { startLine, useLinePlayback } from "@/hooks/useLinePlayback.js";
import { useTries } from "@/hooks/useTries.js";
import { useView } from "@/hooks/useView.js";
import { askQuestion, homeOf, judgedTry, pathOf, stepOf, toldOf, walkTo } from "@/game/what-if.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { isFromKeyboard } from "@/double-press.js";
import { navigate } from "@/hooks/useLocation.js";
import { usePlayedMoves } from "@/hooks/usePlayedMoves.js";
import { useNextInsight } from "@/hooks/useNextInsight.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useSeenOnce } from "@/hooks/useSeen.js";
import { useSettled } from "@/hooks/useSettled.js";
import { useSinceReplayed } from "@/hooks/useSinceReplayed.js";
import { useShowBoard } from "@/hooks/useShowBoard.js";
import { readHasTriedAMove, readLearned, saveFinished, saveHasTriedAMove, saveLearned } from "@/storage/saved.js";
import { useText } from "@/hooks/useText.js";
import { countUse } from "@/usage/usage.js";
import { describeAdvice, describeHeadline, describeLevel, moveName, nameMove } from "@/text/describe.js";
import { describeCard, describeOnward, describePrompt } from "@/text/describe-card.js";

function nameBoard({ t }, game, view, position) {
  const step = stepOf(view);
  const last = pathOf(view)[step - 1];
  if (last) return t("afterMove", { move: nameMove(position + step - 1, last.san) });
  return position === 0 ? t("start") : t("afterMove", { move: moveName(game, position - 1) });
}

const isSlip = (played) => played !== null && verdictOf(played) === "slip";

export function GameView({ game, analysis, line, isFromCard, focus = null, onTryAgain }) {
  const text = useText();
  const hint = useId();
  const [engine] = useState(() => createRememberingEngine(createBrowserEngine()));
  const shown = useView(null);
  const { chosen, setView } = shown;
  const [pointed, setPointed] = useState(null);
  const [revealed, setRevealed] = useState(() => new Set());
  const [hasTriedAMove, setHasTriedAMove] = useState(readHasTriedAMove);
  const [learned, setLearned] = useState(() => new Set(readLearned(game)));
  const { moments, chances } = analysis;
  const [openedOn] = useState(() => openingView(game, analysis, { isFromCard, focus }));
  const opening = useMemo(
    () => keepSentence(openingView(game, analysis, { isFromCard, focus }), openedOn),
    [game, analysis, isFromCard, focus, openedOn],
  );
  const view = shown.view ?? opening;
  const isOrdinary = view.selected !== null && !moments.some(({ ply }) => ply === view.selected);
  const {
    explained: explainedMoves,
    explainAgain,
    explainMoves,
  } = usePlayedMoves({
    engine,
    game,
    ply: isOrdinary ? view.selected : null,
    moments,
  });
  const explainedMove = explainedMoves.get(view.selected);
  const played = useMemo(
    () => (isOrdinary ? playedAt(game, analysis, view.selected, explainedMove) : null),
    [isOrdinary, game, analysis, view.selected, explainedMove],
  );
  const { ask, forget, isAsking, failure } = useAsking(chosen);
  const { boardArea, card: cardArea, showBoard, showBoardOrCard, showBoardAndAnswer, focusBoard } = useShowBoard();
  const next = useNextGame(game);

  useEffect(() => () => engine.stop(), [engine]);

  const headline = describeHeadline(text, game, analysis);
  usePageTitle(headline);

  useLinePlayback(view.mode === "line" ? view : null, setView);
  const turn = turnOf(analysis);
  const slipPlayed = isSlip(played) && played.reason ? played : null;
  const momentOf = ({ selected }) => (selected === null ? turn : moments.find(({ ply }) => ply === selected));
  const moment = isOrdinary ? slipPlayed : momentOf(view);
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
    setView({
      ...(here ? showMoment(here) : { mode: "game", selected: position > 0 ? position - 1 : null }),
      position,
      isStepped: true,
    });
  }

  function reveal(about) {
    if (about === undefined) return;
    const known = new Set(learned).add(insightKeyOf(about));
    setLearned(known);
    saveLearned(game, [...known]);
    if (about) setRevealed((before) => new Set(before).add(about.ply));
  }

  function findQuestion(fen, explained = explainedMoves) {
    const found = questionAt(game, analysis, explained, fen);
    if (!found?.quiz) return null;
    const place = found.moment ? showMoment(found.moment) : showMain(game, analysis);
    return { ...place, quiz: found.quiz };
  }

  function findLate(fen) {
    const { unexplained } = questionAt(game, analysis, explainedMoves, fen) ?? {};
    return unexplained
      ? explainMoves(unexplained).then((late) => findQuestion(fen, new Map([...explainedMoves, ...late])))
      : null;
  }

  const tries = useTries({
    ...shown,
    engine,
    game,
    view,
    findQuestion,
    findLate,
    onTry() {
      if (view.mode !== "try") {
        setHasTriedAMove(true);
        saveHasTriedAMove();
      }
      forget();
      showBoardAndAnswer();
    },
    onSolved: (_, question) => reveal(momentOf(question)),
  });

  const told = toldOf(view);
  const askAndShow = (action, question, step) =>
    ask(action, question, (line) =>
      setView((current) => (isSameView(current, chosen) ? showLine(told, startLine(line, step)) : current)),
    );

  function showBest() {
    countUse("showBetter");
    showBoard();
    reveal(moment);
    if (quiz) tries.noteShown(quiz.ply);
    const step = (judgedTry(told) ?? told.yours)?.step ?? 0;
    if (moment) return setView(showLine(told, startLine(bestLineOf(game, analysis, moment, step))));
    askAndShow("showBest", () => askForLine(engine, game, analysis, quiz));
  }

  const { insight, isFinished } = useNextInsight(game, analysis, { moment, learned });
  useEffect(() => {
    if (isFinished) saveFinished(game);
  }, [isFinished, game]);

  const objection = useMemo(() => objectionTo(game, toldOf(view)), [game, view]);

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
      setView(askQuestion(findQuestion(quiz.fen), homeOf(view)));
    },
    showBest,
    showWhatIf,
    explainAgain,
    askAgain: tries.askAgain,
    leaveTry: (event) => {
      countUse("leaveTry");
      if (isFromKeyboard(event)) focusBoard();
      showBoard();
      setView(homeOf(told));
    },
    playOn: () => {
      showBoard();
      tries.playOn();
    },
    showReply: () => {
      countUse("showReply");
      showBoard();
      setView(showLine(view, startLine(reply)));
    },
    showAnswer: () => {
      showBoard();
      reveal(moment);
      tries.showAnswer();
    },
    askNext: () => {
      showBoard();
      tries.askNext();
    },
    startAgain: tries.startAgain,
    backToMoment: () => setView(moment ? showMoment(moment) : showMain(game, analysis)),
    backToYourMove: () => {
      showBoard();
      setView(told.yours.view);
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
  const isElsewhere = view.mode === "game" && !isTakingBack && moment !== null && board.momentPly === null;
  const isExplaining = told.mode === "game" && !failure;
  const isHintShown = isExplaining && !hasTriedAMove;
  const card = describeCard(text, game, analysis, {
    view: told,
    moment,
    quiz,
    reply,
    isRevealed,
    objection,
    isElsewhere,
    isOrdinary,
    played,
    turn,
    failure,
    onward: analysis.phase === "complete" ? describeOnward(text, insight, next) : null,
  });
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
  const since = useSinceReplayed(game, analysis);
  const sinceSeen = useSeenOnce("seeRepeated");
  const hasAdvice = isAdviceKnown(game, analysis);
  const isAdviceComing = !hasAdvice && analysis.phase === "explaining";
  const advice = useSettled(hasAdvice ? describeAdvice(text, game, analysis) : null, text.code);
  const slip = hasAdvice ? slipBehindSuccess(game, analysis) : null;

  const explained = view.selected ?? "story";
  const subjectIf = (isShown) => (isExplaining && isShown ? explained : null);
  const [level = null] = describeLevel(text, view.selected === null ? ((turn?.mine ? turn : slip) ?? {}) : view);
  const said = [...card.sentences, view.selected === null ? advice : ""].join(" ");
  useCountOnce("seeBestMove", subjectIf(view.selected === null && Boolean(analysis.story.best)));
  useCountOnce("seeSlip", subjectIf(isSlip(played)));
  useCountOnce("readSlip", subjectIf(slipPlayed !== null));
  useCountOnce("seeLevel", subjectIf(level !== null && said.includes(level)));
  const [asked, setAsked] = useState([]);
  const isTimeToAsk = !isOrdinary && (view.selected !== null || !isAdviceComing);
  if (isTimeToAsk && !asked.includes(explained)) setAsked([...asked, explained]);

  const stepThrough = useEffectEvent((event) => {
    if (event.defaultPrevented) return;
    const isTyping = event.target.closest("input, textarea, select");
    const isSolving = view.mode === "try";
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
                isWaiting={card.isWaiting || isAsking}
                isAboutChances={["game", "whatIf"].includes(told.mode) && !isPlain(analysis)}
                actions={actions}
                onPress={forget}
              >
                {isHintShown && (
                  <p id={hint} className="card__hint">
                    {text.t("whatIfHint")}
                  </p>
                )}
                {isExplaining && view.selected === null && (hasAdvice || isAdviceComing) && (
                  <section className="advice">
                    <h3>{text.t("nextTime")}</h3>
                    <p>{advice ?? text.t("checkingOtherMoves")}</p>
                    {slip && (
                      <button type="button" className="button button--small" onClick={() => select(slip)}>
                        <span>{text.t("goToMove", { number: moveNumber(slip.ply) })}</span>
                        <Arrow />
                      </button>
                    )}
                  </section>
                )}
                {isExplaining && view.selected === null && since && <SinceReplayed since={since} ref={sinceSeen} />}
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
              onPick={tries.pick}
              canScroll={view.mode !== "try"}
              canDrag={tries.canDrag}
              prompt={view.mode === "try" && !view.isShown && !view.answered ? describePrompt(text, view) : null}
            />
            <StepButtons {...walk} />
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
