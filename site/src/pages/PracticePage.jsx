import { useEffect, useEffectEvent, useState } from "react";
import { Arrow } from "@/components/Arrow.jsx";
import { Board } from "@/components/Board.jsx";
import { Card } from "@/components/Card.jsx";
import { GameFrame, Position } from "@/components/GameFrame.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { PracticeLink } from "@/components/PracticeLink.jsx";
import { StepButtons } from "@/components/StepButtons.jsx";
import { EngineProblem } from "@/components/Problem.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { focusOnArrival } from "@/focus.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { bestLineOf } from "@/game/lines.js";
import { readAgain } from "@/library/background-reading.js";
import { gamesReplayed, readReplayed } from "@/library/filters.js";
import { findPuzzles, lessonOf, mayFindMore, mayHaveWaiting, RESULTS, SET_SIZE } from "@/library/practice.js";
import { isPlain } from "@/game/moments.js";
import { describeLineBoard, describePuzzleBoard, showQuiz } from "@/game/puzzle.js";
import { chanceOfTry, describeWhatIfBoard, isSolved, judgedTry, pathOf, toldOf, walkTo } from "@/game/what-if.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { startLine, useLinePlayback } from "@/hooks/useLinePlayback.js";
import { addressOf, gamesAddress, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { rememberSummary, usePracticeSession } from "@/hooks/usePracticeSession.js";
import { useShowBoard } from "@/hooks/useShowBoard.js";
import { useText } from "@/hooks/useText.js";
import { useTries } from "@/hooks/useTries.js";
import { useView } from "@/hooks/useView.js";
import { hasPlayers, readPractised } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { prefersStillness } from "@/motion.js";
import { describePracticeCard, describePracticeLine, describePrompt } from "@/text/describe-card.js";
import { describeAdvice, describeHeadline, describeOpponent, describeReason } from "@/text/describe.js";
import { localeOf } from "@/text/index.js";
import "./PracticePage.css";

const EMPTY_BOARD = "8/8/8/8/8/8/8/8 w - - 0 1";
const THEIR_MOVE_MS = 500;
const TONES = { [RESULTS.first]: "good", [RESULTS.later]: "even", [RESULTS.shown]: "bad" };

export function PracticePage() {
  const { t } = useText();
  usePageTitle(t("practice"));
  const { query } = useLocation();
  const replayed = readReplayed(query);
  return <Practice key={Object.values(replayed).join()} replayed={replayed} />;
}

function Practice({ replayed }) {
  const library = useLibrary();
  const { storyOf, isChecking, areStoriesReady, engineProblem } = library;
  const games = gamesReplayed(library.games, replayed);
  const puzzles = findPuzzles(games, storyOf, replayed.pattern);
  const session = usePracticeSession(replayed, puzzles);
  const [engine] = useState(() => createRememberingEngine(createBrowserEngine()));
  const [isAnotherSet, setIsAnotherSet] = useState(false);
  useEffect(() => () => engine.stop(), [engine]);

  const { done, current, waiting } = session;
  const hasUnread = mayFindMore(games, storyOf);
  const isOpening = hasPlayers() && !areStoriesReady;
  const isStillReading = isOpening || isChecking || (hasUnread && !engineProblem);
  if (current) {
    const isRecorded = done.some(({ key }) => key === current.key);
    const total = isStillReading ? SET_SIZE : Math.min(SET_SIZE, done.length + (isRecorded ? 0 : 1) + waiting);
    return (
      <Puzzle
        key={current.key}
        puzzle={current}
        session={session}
        total={total}
        engine={engine}
        isFirst={done.length === 0 && !isAnotherSet}
      />
    );
  }
  if (done.length < SET_SIZE && isStillReading) return <Searching done={done} />;
  if (done.length > 0) {
    const startAgain = () => {
      setIsAnotherSet(true);
      session.startAgain();
    };
    return <Summary done={done} puzzles={puzzles} onStartAgain={startAgain} />;
  }
  if (hasUnread && engineProblem) return <EngineProblem name={engineProblem} onTryAgain={readAgain} />;
  return <Ending isDone={puzzles.length > 0} library={library} />;
}

function Ending({ isDone, library: { games, storyOf } }) {
  const { t } = useText();
  const [mayHaveOthers] = useState(() => mayHaveWaiting(games, storyOf, readPractised()));
  const isPartDone = isDone && mayHaveOthers;
  const ending = isDone ? "practiceEnough" : "practiceNone";
  return (
    <Message
      title={t(isPartDone ? "practiceEnoughOfThese" : ending)}
      action={
        <div className="buttons">
          {isPartDone && <PracticeLink name="practiceOthers" isMain />}
          <GamesLink />
        </div>
      }
    >
      {t(`${ending}Why`)}
    </Message>
  );
}

const GamesLink = () => {
  const { t } = useText();
  return (
    <Link className="button" href={gamesAddress()}>
      {t("allGames")}
    </Link>
  );
};

function Searching({ done }) {
  const { t } = useText();
  return (
    <GameFrame
      story={
        <>
          <h1>{t("practice")}</h1>
          <Progress done={done} total={SET_SIZE} />
          <section className="card">
            <p role="status">{t("practiceSearching")}</p>
            <progress aria-label={t("practiceSearching")} />
          </section>
        </>
      }
      board={
        <>
          <PlayerRow fallback="" />
          <Position chance={50} side="white">
            <Board fen={EMPTY_BOARD} label="" />
          </Position>
          <PlayerRow fallback="" />
        </>
      }
    />
  );
}

function Puzzle({ puzzle: { game, analysis, moment, quiz }, session, total, engine, isFirst }) {
  const text = useText();
  const { t, code } = text;
  const shown = useView(() => showQuiz({ selected: null, position: quiz.ply }, quiz));
  const { view, setView } = shown;
  const [pointed, setPointed] = useState(null);
  const [isTheirMove, setIsTheirMove] = useState(() => moment.ply > 0 && !prefersStillness());
  const [shownLine, setShownLine] = useState(null);
  const { boardArea, card: cardArea, showBoard, showBoardAndAnswer } = useShowBoard();
  const { done } = session;

  const openNext = useEffectEvent(() => !isFirst && showBoard());
  useEffect(() => {
    openNext();
  }, []);

  useLinePlayback(shownLine, setShownLine);

  const line = shownLine?.line;
  const showPlayed = useEffectEvent(showBoard);
  useEffect(() => {
    if (line) showPlayed();
  }, [line]);

  useEffect(() => {
    if (!isTheirMove) return undefined;
    const timer = setTimeout(() => setIsTheirMove(false), THEIR_MOVE_MS);
    return () => clearTimeout(timer);
  }, [isTheirMove]);

  const number = done.length + (done.some(({ key }) => key === session.current.key) ? 0 : 1);
  const tries = useTries({
    ...shown,
    engine,
    game,
    isActive: !isTheirMove,
    isReplay: true,
    onTry: showBoardAndAnswer,
    onSolved: (result) => session.record(RESULTS[result]),
  });
  const told = toldOf(view);
  const isDone = isSolved(told) || done.some(({ key }) => key === session.current.key);
  const isLast = number >= total;
  const card = shownLine
    ? describePracticeLine(text, game, analysis, { view, moment, line: shownLine.line, isLast })
    : describePracticeCard(text, game, analysis, {
        view: told,
        moment,
        isDone,
        isLast,
      });

  function showBest() {
    countUse("showBetter");
    setView(told);
    setShownLine(startLine(bestLineOf(game, analysis, moment, judgedTry(told).step)));
  }

  const date = new Date(game.playedAt).toLocaleDateString(localeOf(code), { day: "numeric", month: "long" });
  const actions = {
    ...tries,
    playOn: () => {
      tries.playOn();
      showBoard();
    },
    askNext: () => {
      tries.askNext();
      showBoard();
    },
    showAnswer: () => {
      tries.showAnswer();
      showBoard();
    },
    showBest,
    backToYourMove: () => {
      setShownLine(null);
      showBoard();
    },
    skip: () => {
      countUse("skip");
      session.skip();
    },
    next: session.next,
  };
  const isTried = view.mode === "whatIf";
  const chance = shownLine?.line.chance ?? (isTried ? chanceOfTry(view) : null) ?? moment.before;
  const board = shownLine
    ? describeLineBoard(shownLine)
    : isTheirMove
      ? { fen: game.positions[moment.ply - 1] }
      : isTried
        ? describeWhatIfBoard(game, view)
        : describePuzzleBoard(view);
  const walk = shownLine
    ? {
        position: shownLine.step,
        last: shownLine.line.moves.length,
        onMove: (step) => setShownLine({ ...shownLine, step, isWalked: true }),
      }
    : {
        position: isTried ? view.step : 0,
        last: isTried ? pathOf(view).length : 0,
        onMove: (step) => setView(walkTo(view, step)),
      };

  return (
    <PointerContext value={{ point: setPointed, pointed, showBoard }}>
      <GameFrame
        story={
          <>
            <h1>{t("practice")}</h1>
            <Progress done={done} total={total} number={number} />
            <div className="game__card" ref={cardArea}>
              <Card
                {...card}
                isAboutChances={told.mode === "whatIf" && !isPlain(analysis)}
                actions={actions}
                takesFocus={!isFirst}
              >
                {isDone && (
                  <section className="advice">
                    <h3>{t("nextTime")}</h3>
                    <p>{describeAdvice(text, game, analysis)}</p>
                  </section>
                )}
              </Card>
            </div>
            <p className="small practice__from">
              {t("practiceFrom", { opponent: describeOpponent(text, game), date })}{" "}
              {isDone && <Link href={addressOf(game)}>{t("practiceWholeGame")}</Link>}
            </p>
          </>
        }
        boardRef={boardArea}
        board={
          <>
            <PlayedBoard
              {...board}
              game={game}
              chance={chance}
              clocks={{ yours: game.moves[moment.ply - 2]?.clock }}
              pointed={pointed?.square}
              label={t("board")}
              onPick={shownLine ? null : tries.pick}
              canScroll={isTried}
              canDrag={shownLine ? () => false : tries.canDrag}
              prompt={
                isTheirMove || shownLine || isTried || view.isShown || view.answered ? null : describePrompt(text, view)
              }
            />
            <StepButtons {...walk} />
          </>
        }
      />
    </PointerContext>
  );
}

function Progress({ done, total, number = done.length + 1 }) {
  const { t } = useText();
  return (
    <div className="practice__progress">
      <span>{t("practiceProgress", { number, total })}</span>
      <ol aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <li key={i} className={done[i]?.result ?? (i === number - 1 ? "current" : "")} />
        ))}
      </ol>
    </div>
  );
}

function Summary({ done, puzzles, onStartAgain }) {
  const text = useText();
  const { t } = text;
  const shown = done.flatMap(({ key, result }) => {
    const puzzle = puzzles.find((other) => other.key === key);
    return puzzle ? [{ ...puzzle, result }] : [];
  });
  const found = done.filter(({ result }) => result === RESULTS.first).length;
  useEffect(() => countUse("finishPractice"), []);
  useEffect(() => rememberSummary(done), [done]);
  const lesson = lessonOf(shown);

  return (
    <div className="games">
      <h1 ref={focusOnArrival}>{t("practiceDone", { found, total: done.length })}</h1>
      {lesson && (
        <section className="advice practice__lesson">
          <h2>
            {t("practiceLesson", {
              count: lesson.count,
              total: done.length,
              pattern: t(`pattern_${lesson.pattern}`).toLowerCase(),
            })}
          </h2>
          <p>{describeAdvice(text, ...lessonExample(shown, lesson))}</p>
        </section>
      )}
      <ul className="games__list">
        {shown.map(({ key, game, analysis, moment, quiz, result }) => (
          <li key={key}>
            <Link className={`game-row game-row--${TONES[result]}`} href={addressOf(game)}>
              <Board fen={quiz.fen} isFlipped={game.side === "black"} label="" site={game.site} />
              <span className="game-row__text">
                <b>{describeHeadline(text, game, analysis)}</b>
                <span>{t("practiceAnswer", { move: quiz.answer })}</span>
              </span>
              <span className="game-row__why">
                {describeReason(text, game, moment, analysis.level, { isRevealed: true })}
              </span>
              <span className="game-row__details">
                <b className={TONES[result]}>{t(`practice_${result}`)}</b>
                <span>{describeOpponent(text, game)}</span>
              </span>
              <Arrow />
            </Link>
          </li>
        ))}
      </ul>
      {found < done.length && <p>{t("practiceTomorrow")}</p>}
      <div className="buttons">
        <PassingButton className="button button--main" onClick={onStartAgain}>
          {t("practiceMore")}
        </PassingButton>
        <GamesLink />
      </div>
    </div>
  );
}

function lessonExample(shown, { pattern }) {
  const { game, analysis } = shown.find((puzzle) => lessonOf([puzzle, puzzle])?.pattern === pattern);
  return [game, analysis];
}
