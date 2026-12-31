import { useEffect, useState } from "react";
import { unpackAnswers } from "@insights/answers.js";
import { decodeGame } from "@insights/handoff.js";
import { GameFrame } from "@/components/GameFrame.jsx";
import { Message } from "@/components/Message.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { EngineProblem, Problem } from "@/components/Problem.jsx";
import { prepareStockfish } from "@/engine/stockfish-files.js";
import { handOver, openLibrary } from "@/library/library.js";
import { isReadable } from "@/library/lists.js";
import { readPlayers, saveHasExtension, savePlayers, saveViewed } from "@/storage/saved.js";
import { PROBLEMS, problemOf, readGame } from "@/library/sites.js";
import { useAnalysis } from "@/hooks/useAnalysis.js";
import { useFillingBar } from "@/hooks/useFillingBar.js";
import { dropFlags, useLocation } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import { EXTENSION_VERSION, WITHOUT_STOCKFISH } from "@/usage/contract.js";
import { countUse, reportPlayer, reportProblem, sendCount } from "@/usage/usage.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { Reading } from "@/pages/game/Reading.jsx";
import { describeOutcome, formatTimeControl, siteName } from "@/text/describe.js";

const ARRIVAL_FLAGS = ["from", "card", "move", "answers", "version", "why"];
const SIDES = ["white", "black"];
const NOTHING_YET = "\u00a0";
const NOT_FETCHED = {
  players: { you: {}, opponent: {} },
  moves: [],
  positions: ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
};

function reportOfCard(flags) {
  const [version, why] = [flags.get("version"), flags.get("why")];
  return {
    type: "card",
    hasStockfish: flags.get("card") === "stockfish",
    version: EXTENSION_VERSION.test(version) ? version : null,
    why: WITHOUT_STOCKFISH.includes(why) ? why : null,
  };
}

function readArrival({ site, id, hash }) {
  const flags = new URLSearchParams(hash.slice(1));
  const isFromCard = flags.get("from") === "card";
  const hasCard = flags.get("card") !== null;
  const carried = decodeGame({ site, id, hash });
  return {
    carried,
    cardAnswers: carried && isFromCard ? unpackAnswers(carried, flags.get("answers")) : null,
    isFromCard,
    cardReport: hasCard ? reportOfCard(flags) : null,
    isFromExtension: isFromCard || hasCard,
    isExample: flags.has("example"),
    side: flags.get("side"),
    focus: isFromCard && flags.has("move") ? Number(flags.get("move")) : null,
  };
}

export function GamePage({ site, id }) {
  const { hash, query } = useLocation();
  const [arrival] = useState(() => readArrival({ site, id, hash }));
  const { carried, cardAnswers, isFromCard, cardReport, isFromExtension, isExample, focus, side } = arrival;
  const username = query.get("as") ?? readPlayers()[site];

  useEffect(() => dropFlags(ARRIVAL_FLAGS), []);

  useEffect(() => {
    if (cardReport) sendCount(cardReport);
  }, [cardReport]);

  const player = isFromExtension ? (carried?.players.you.name ?? null) : null;

  useEffect(() => {
    if (isFromExtension) saveHasExtension();
  }, [isFromExtension]);

  useEffect(() => {
    if (!player) return;
    if (!readPlayers()[site]) savePlayers({ ...readPlayers(), [site]: player });
    openLibrary(readPlayers());
    handOver(carried);
  }, [site, player, carried]);

  return carried ? (
    <ReadyGame game={carried} cardAnswers={cardAnswers} isFromCard={isFromCard} focus={focus} isExample={isExample} />
  ) : (
    <FetchedGame
      site={site}
      id={id}
      username={username}
      side={[site === "lichess" && query.get("side"), side].find((asked) => SIDES.includes(asked))}
    />
  );
}

function FetchedGame({ site, id, username, side }) {
  const [attempt, setAttempt] = useState(0);
  const [{ game, problem }, setState] = useState({});

  useEffect(() => {
    prepareStockfish();
  }, []);

  useEffect(() => {
    let isCurrent = true;
    readGame({ site, id, username, side })
      .then((found) => isCurrent && setState({ game: found }))
      .catch((err) => {
        console.error("Couldn't read the game", err);
        const found = problemOf(err, PROBLEMS.offline);
        if (!isCurrent) return;
        reportProblem(found, { site, err });
        setState({ problem: found });
      });
    return () => {
      isCurrent = false;
    };
  }, [site, id, username, side, attempt]);

  function tryAgain() {
    setState({});
    setAttempt(attempt + 1);
  }

  const fetching = <Reading game={{ ...NOT_FETCHED, site, side: side ?? "white" }} />;
  if (game) return <ReadyGame game={game} meanwhile={fetching} />;
  if (!problem) return fetching;
  return <Problem name={problem} onTryAgain={tryAgain} />;
}

const originalAddress = ({ site, id, side, speed }) =>
  site === "lichess"
    ? `https://lichess.org/${id}${side === "black" ? "/black" : ""}`
    : `https://www.chess.com/game/${speed === "daily" ? "daily" : "live"}/${id}`;

function GameLine({ game, isExample }) {
  const text = useText();
  const { t } = text;
  const details = { site: siteName(game.site), outcome: describeOutcome(text, game) };
  return (
    <p className="game-line">
      {isExample && <b className="game-line__example">{t("example")} </b>}
      {game.timeControl
        ? t("gameLine", { ...details, time: formatTimeControl(game.timeControl) })
        : t("gameLineUntimed", details)}
      {!isExample && (
        <>
          {" "}
          <a href={originalAddress(game)} onClick={() => countUse("openOriginal")}>
            {t("openOriginal", { site: details.site })}
          </a>
        </>
      )}
    </p>
  );
}

function ReadyGame({
  game,
  cardAnswers = null,
  isFromCard = false,
  focus = null,
  isExample = false,
  meanwhile = null,
}) {
  const { t, tCount } = useText();
  const line = <GameLine game={game} isExample={isExample} />;

  useEffect(() => {
    if (isExample) return;
    saveViewed(game);
    reportPlayer(game);
  }, [game, isExample]);

  if (!isReadable(game)) {
    return (
      <>
        {line}
        <Message title={t("problem_tooShort")}>
          {tCount("problem_tooShortWhy", Math.ceil(game.moves.length / 2))}
        </Message>
      </>
    );
  }
  return (
    <AnalysedGame
      key={[game.site, game.id, game.side].join("/")}
      game={game}
      line={line}
      cardAnswers={cardAnswers}
      isFromCard={isFromCard}
      focus={focus}
      isExample={isExample}
      meanwhile={meanwhile}
    />
  );
}

function Opening({ game, line, focus }) {
  const { t } = useText();
  return (
    <GameFrame
      story={
        <>
          {line}
          <h1 aria-hidden="true">{NOTHING_YET}</h1>
        </>
      }
      board={<PlayedBoard game={game} chance={50} fen={game.positions[(focus ?? -1) + 1]} label={t("board")} />}
    />
  );
}

function AnalysedGame({ game, line, cardAnswers, isFromCard, focus, isExample, meanwhile }) {
  const {
    analysis: latest,
    needsStockfish,
    tryAgain,
  } = useAnalysis(game, { startsWithHook: isFromCard, focus, isExample, cardAnswers });
  const analysis = useFillingBar(latest);

  if (analysis.phase === "recalling") {
    return cardAnswers ? <Opening game={game} line={line} focus={focus} /> : meanwhile;
  }
  if (analysis.phase === "failed") return <EngineProblem name={analysis.problem} onTryAgain={tryAgain} />;
  if (analysis.phase === "reading") {
    return (
      <Reading
        game={game}
        line={line}
        chances={analysis.chances}
        focus={focus}
        deeper={analysis}
        needsStockfish={needsStockfish}
      />
    );
  }
  return (
    <GameView game={game} analysis={analysis} line={line} isFromCard={isFromCard} focus={focus} onTryAgain={tryAgain} />
  );
}
