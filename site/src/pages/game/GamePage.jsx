import { useEffect, useState } from "react";
import { moveNumber } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { decodeGame } from "@insights/handoff.js";
import { findSwings } from "@insights/story.js";
import { Board } from "@/components/Board.jsx";
import { ChancesArea } from "@/components/Chart.jsx";
import { GameFrame, Position } from "@/components/GameFrame.jsx";
import { Message } from "@/components/Message.jsx";
import { openLibrary } from "@/library/library.js";
import { PlayerRow } from "@/components/PlayerRow.jsx";
import { readPlayers, saveHasExtension, savePlayers, saveViewed } from "@/storage/saved.js";
import { PROBLEMS, readGame, SiteError } from "@/library/sites.js";
import { useAnalysis } from "@/hooks/useAnalysis.js";
import { dropFlags, useLocation } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import { countUse, reportPlayer, sendCount } from "@/usage/usage.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { describeOutcome, formatTimeControl, moveName, siteName } from "@/text/describe.js";

const SHORTEST_GAME = 10;
const STANDS_OUT = 15;
const NOT_FETCHED = {
  players: { you: {}, opponent: {} },
  side: "white",
  moves: [],
  positions: ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
};

const ARRIVAL_FLAGS = ["from", "card", "move"];

function readArrival({ site, id, hash }) {
  const flags = new URLSearchParams(hash.slice(1));
  const isFromCard = flags.get("from") === "card";
  const card = flags.get("card");
  return {
    carried: decodeGame({ site, id, hash }),
    isFromCard,
    card,
    isFromExtension: isFromCard || card !== null,
    isExample: flags.has("example"),
    side: flags.get("side"),
    focus: isFromCard && flags.has("move") ? Number(flags.get("move")) : null,
  };
}

export function GamePage({ site, id }) {
  const { hash, query } = useLocation();
  const [arrival] = useState(() => readArrival({ site, id, hash }));
  const { carried, isFromCard, card, isFromExtension, isExample, focus, side } = arrival;
  const username = query.get("as") ?? readPlayers()[site];

  useEffect(() => dropFlags(ARRIVAL_FLAGS), []);

  useEffect(() => {
    if (card) sendCount({ type: "card", hasStockfish: card === "stockfish" });
  }, [card]);

  const player = isFromExtension ? (carried?.players.you.name ?? null) : null;

  useEffect(() => {
    if (isFromExtension) saveHasExtension();
  }, [isFromExtension]);

  useEffect(() => {
    if (!player || readPlayers()[site]) return;
    savePlayers({ ...readPlayers(), [site]: player });
    openLibrary(readPlayers());
  }, [site, player]);

  return carried ? (
    <ReadyGame game={carried} isFromCard={isFromCard} focus={focus} isExample={isExample} />
  ) : (
    <FetchedGame site={site} id={id} username={username} side={query.get("side") ?? side ?? undefined} />
  );
}

function FetchedGame({ site, id, username, side }) {
  const { t } = useText();
  const [attempt, setAttempt] = useState(0);
  const [{ game, problem }, setState] = useState({});

  useEffect(() => {
    let isCurrent = true;
    readGame({ site, id, username, side })
      .then((found) => isCurrent && setState({ game: found }))
      .catch((err) => {
        console.error("Couldn't read the game", err);
        const found = err instanceof SiteError ? err.problem : PROBLEMS.offline;
        if (!isCurrent) return;
        countUse(`problem_${found}`);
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

  if (game) return <ReadyGame game={game} />;
  if (!problem) return <Reading site={site} />;
  return (
    <Message
      title={t(`problem_${problem}`)}
      action={
        <button type="button" className="button button--main" onClick={tryAgain}>
          {t("tryRequestAgain")}
        </button>
      }
    >
      {t(`problem_${problem}Why`)}
    </Message>
  );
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

function ReadyGame({ game, isFromCard = false, focus = null, isExample = false }) {
  const { t, tCount } = useText();
  const line = <GameLine game={game} isExample={isExample} />;

  useEffect(() => {
    if (isExample) return;
    saveViewed(game);
    reportPlayer(game);
  }, [game, isExample]);

  if (game.moves.length < SHORTEST_GAME) {
    return (
      <>
        {line}
        <Message title={t("problem_tooShort")}>
          {tCount("problem_tooShortWhy", Math.ceil(game.moves.length / 2))}
        </Message>
      </>
    );
  }
  const key = `${game.site}/${game.id}/${game.side}`;
  return <AnalysedGame key={key} game={game} line={line} isFromCard={isFromCard} focus={focus} />;
}

function AnalysedGame({ game, line, isFromCard, focus }) {
  const { t } = useText();
  const analysis = useAnalysis(game, { startsWithHook: isFromCard, focus });

  if (analysis.phase === "failed") return <Message title={t("problem_engine")}>{t("problem_engineWhy")}</Message>;
  if (analysis.phase === "reading") {
    return <Reading site={game.site} game={game} line={line} chances={analysis.chances} focus={focus} />;
  }
  return <GameView game={game} analysis={analysis} line={line} isFromCard={isFromCard} focus={focus} />;
}

function Reading({ site, game = NOT_FETCHED, line = <BlankLine />, chances = [], focus = null }) {
  const { t } = useText();
  const plies = game.moves.length;
  const read = Math.max(0, chances.length - 1);
  const isRead = plies > 0 && read === plies;
  const position = focus === null ? read : focus + 1;
  const { you, opponent } = game.players;
  const [biggest] = findSwings(chances)
    .filter(({ ply, change }) => (isMine(game, ply) ? -change : change) >= STANDS_OUT)
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change));

  return (
    <GameFrame
      story={
        <>
          {line}
          <h1>{t("reading")}</h1>
          <section className="card">
            <progress max={plies || 1} value={read} aria-label={t("reading")} />
            <p>
              {plies
                ? isRead
                  ? t("explaining")
                  : t("readingMove", { move: moveNumber(Math.max(0, read - 1)), total: Math.ceil(plies / 2) })
                : t("gettingGame", { site: siteName(site) })}
            </p>
            {biggest ? (
              <div>
                <h2>{t("standsOut")}</h2>
                <p>
                  {t("standsOutText", {
                    move: moveName(game, biggest.ply),
                    before: Math.round(biggest.before),
                    after: Math.round(biggest.after),
                  })}
                </p>
              </div>
            ) : (
              !isRead && <p>{t("nothingYet")}</p>
            )}
          </section>
        </>
      }
      board={
        <>
          <PlayerRow {...opponent} fallback={plies ? t("opponentFallback") : ""} clock={null} />
          <Position chance={chances[position] ?? chances[read] ?? 50}>
            <Board
              fen={game.positions[position]}
              isFlipped={game.side === "black"}
              label={t("board")}
              hasLabels
              site={site}
            />
          </Position>
          <PlayerRow {...you} fallback={plies ? t("youFallback") : ""} clock={null} />
        </>
      }
      chart={
        <section className="chances">
          <h2>{t("yourChances")}</h2>
          <ChancesArea chances={chances} plies={plies} label={t("chancesLabel")} />
        </section>
      }
    />
  );
}

const BlankLine = () => (
  <p className="game-line sweep" aria-hidden="true">
    <span className="blank" style={{ width: 230, height: "0.8em" }} />
  </p>
);
