import { useEffect, useState } from "react";
import { encodeGame } from "@insights/handoff.js";
import { Board } from "@/components/Board.jsx";
import { Card } from "@/components/Card.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { chooseSet, findPuzzles, SET_SIZE } from "@/game/practice.js";
import { describePuzzleBoard, startPuzzle } from "@/game/puzzle.js";
import { readPractised, savePractised } from "@/games/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { gamesAddress, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { PointerContext } from "@/hooks/usePointer.js";
import { usePuzzle } from "@/hooks/usePuzzle.js";
import { useText } from "@/hooks/useText.js";
import { describePracticeCard } from "@/text/describe-card.js";
import { describeAdvice, describeHeadline, describeOpponent } from "@/text/describe.js";
import { localeOf } from "@/text/index.js";

const EMPTY_BOARD = "8/8/8/8/8/8/8/8 w - - 0 1";

export function PracticePage() {
  const { t } = useText();
  usePageTitle(t("practice"));
  const { query } = useLocation();
  const { games, storyOf, read, readable, isChecking, isPaused, hasFailed } = useLibrary();
  const [round, setRound] = useState(0);
  const puzzles = findPuzzles(games, storyOf, query.get("pattern"));
  const isStillReading = isChecking || (read < readable && !isPaused && !hasFailed);

  if (puzzles.length < SET_SIZE && isStillReading) return <PracticeOutline found={puzzles.length} />;
  if (puzzles.length === 0) {
    return (
      <Message title={t("practiceNone")} action={<GamesLink />}>
        {t("practiceNoneWhy")}
      </Message>
    );
  }
  return <PracticeSet key={round} puzzles={puzzles} onMore={() => setRound(round + 1)} />;
}

const GamesLink = () => {
  const { t } = useText();
  return (
    <Link className="button" href={gamesAddress()}>
      {t("allGames")}
    </Link>
  );
};

function PracticeOutline({ found }) {
  const { t } = useText();
  return (
    <div className="game">
      <div className="game__story">
        <h1>{t("practice")}</h1>
        <p role="status">{t("practiceWaiting", { found })}</p>
      </div>
      <div className="game__board-column">
        <div className="game__board">
          <Board fen={EMPTY_BOARD} label="" />
        </div>
      </div>
    </div>
  );
}

function PracticeSet({ puzzles, onMore }) {
  const { t } = useText();
  const [set] = useState(() => chooseSet(puzzles, readPractised()));
  const [results, setResults] = useState([]);
  const [engine] = useState(() => createBrowserEngine());
  useEffect(() => () => engine.stop(), [engine]);

  function finish(result) {
    savePractised({ ...readPractised(), [set[results.length].key]: result });
    setResults([...results, result]);
  }

  if (set.length === 0) {
    const again = () => {
      savePractised({});
      onMore();
    };
    return (
      <Message
        title={t("practiceAllFound")}
        action={
          <div className="buttons">
            <button type="button" className="button button--main" onClick={again}>
              {t("practiceAgain")}
            </button>
            <GamesLink />
          </div>
        }
      >
        {t("practiceAllFoundWhy")}
      </Message>
    );
  }
  if (results.length === set.length) return <PracticeSummary set={set} results={results} onMore={onMore} />;
  const puzzle = set[results.length];
  return (
    <PracticePuzzle key={puzzle.key} puzzle={puzzle} set={set} results={results} engine={engine} onDone={finish} />
  );
}

function PracticePuzzle({ puzzle: { game, analysis, moment, quiz }, set, results, engine, onDone }) {
  const text = useText();
  const { t, code } = text;
  const [view, setView] = useState(() => startPuzzle(quiz));
  const [wasShown, setWasShown] = useState(false);
  const [isSolved, setIsSolved] = useState(false);
  const [pointed, setPointed] = useState(null);
  const puzzle = usePuzzle({ engine, game, view, setView, onSolved: () => setIsSolved(true) });
  const isLast = results.length === set.length - 1;
  const card = describePracticeCard(text, game, analysis, { view, moment, isSolved, isLast });
  const date = new Date(game.playedAt).toLocaleDateString(localeOf(code), { day: "numeric", month: "long" });
  const actions = {
    ...puzzle,
    showAnswer: () => {
      setWasShown(true);
      puzzle.showAnswer();
    },
    skip: () => onDone("shown"),
    next: () => onDone(wasShown ? "shown" : "found"),
  };

  return (
    <PointerContext value={setPointed}>
      <div className="game">
        <div className="game__story">
          <h1>{t("practice")}</h1>
          <Progress set={set} results={results} />
          <Card {...card} actions={actions} />
          {isSolved && (
            <section className="advice">
              <h2>{t("nextTime")}</h2>
              <p>{describeAdvice(text, game, analysis)}</p>
            </section>
          )}
          <p className="small practice__from">
            {t("practiceFrom", { opponent: describeOpponent(text, game), date })}{" "}
            {isSolved && <Link href={`/${game.site}/${game.id}#${encodeGame(game)}`}>{t("practiceWholeGame")}</Link>}
          </p>
        </div>
        <div className="game__board-column">
          <div className="game__board">
            <PlayerRow {...game.players.opponent} fallback={t("opponentFallback")} clock={null} />
            <Board
              {...describePuzzleBoard(view)}
              hasLabels
              site={game.site}
              pointed={pointed}
              isFlipped={game.side === "black"}
              label={t("board")}
              onPick={puzzle.pick}
              canDrag={puzzle.canDrag}
            />
            <PlayerRow {...game.players.you} fallback={t("youFallback")} clock={game.moves[moment.ply].clock} />
          </div>
        </div>
      </div>
    </PointerContext>
  );
}

function Progress({ set, results }) {
  const { t } = useText();
  return (
    <div className="practice__progress">
      <span>{t("practiceProgress", { number: results.length + 1, total: set.length })}</span>
      <ol aria-hidden="true">
        {set.map(({ key }, i) => (
          <li key={key} className={results[i] ?? (i === results.length ? "current" : "")} />
        ))}
      </ol>
    </div>
  );
}

function PracticeSummary({ set, results, onMore }) {
  const text = useText();
  const { t } = text;
  const found = results.filter((result) => result === "found").length;
  return (
    <div className="games">
      <h1>{t("practiceDone", { found, total: set.length })}</h1>
      <ul className="games__list">
        {set.map(({ key, game, analysis, quiz }, i) => (
          <li key={key}>
            <Link
              className={`game-row game-row--${results[i] === "found" ? "good" : "bad"}`}
              href={`/${game.site}/${game.id}#${encodeGame(game)}`}
            >
              <Board fen={quiz.fen} isFlipped={game.side === "black"} label="" site={game.site} />
              <span className="game-row__text">
                <b>{describeHeadline(text, game, analysis)}</b>
                <span>{describeOpponent(text, game)}</span>
              </span>
              <span className="game-row__pattern">{t(`practice_${results[i]}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="buttons">
        <button type="button" className="button button--main" onClick={onMore}>
          {t("practiceMore")}
        </button>
        <GamesLink />
      </div>
    </div>
  );
}
