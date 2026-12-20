import { useEffect, useState } from "react";
import { encodeGame } from "@insights/handoff.js";
import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { keyOf, readAnalyses, readPlayers } from "@/games/saved.js";
import { PROBLEMS, readGames, SiteError } from "@/games/sites.js";
import { useText } from "@/hooks/useText.js";
import { describeHeadline, formatTimeControl, siteName } from "@/text/describe.js";

const MOST_GAMES = 30;
const RESULT_TONES = { won: "good", lost: "bad", drew: "" };

async function readAllGames(players) {
  const sites = Object.entries(players).filter(([, username]) => username);
  const results = await Promise.allSettled(
    sites.map(([site, username]) => readGames({ site, username, most: MOST_GAMES })),
  );
  const games = results
    .flatMap(({ value = [] }) => value)
    .filter(({ moves }) => moves.length > 0)
    .toSorted((a, b) => b.playedAt - a.playedAt);
  const problems = results.flatMap(({ reason }, i) =>
    reason ? [{ site: sites[i][0], problem: reason instanceof SiteError ? reason.problem : PROBLEMS.offline }] : [],
  );
  return { games, problems, analyses: await readAnalyses(games) };
}

export function GamesPage() {
  const { t } = useText();
  const [players] = useState(readPlayers);
  const [found, setFound] = useState(null);

  useEffect(() => {
    let isCurrent = true;
    readAllGames(players).then((result) => isCurrent && setFound(result));
    return () => {
      isCurrent = false;
    };
  }, [players]);

  if (!found) return <Message title={t("readingGames")} />;
  return (
    <div className="games">
      <div className="games__heading">
        <h1>{t("yourGames")}</h1>
        <Link href="/">{t("changePlayers")}</Link>
      </div>
      {found.problems.map(({ site, problem }) => (
        <p key={site} className="notice">
          <b>{siteName(site)}:</b> {t(`problem_${problem}`)}. {t(`problem_${problem}Why`)}
        </p>
      ))}
      {found.games.length === 0 && found.problems.length === 0 && <p>{t("noGames")}</p>}
      <ul>
        {found.games.map((game) => (
          <li key={keyOf(game)}>
            <GameRow game={game} analysis={found.analyses.get(keyOf(game))} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function GameRow({ game, analysis }) {
  const text = useText();
  const { t, code } = text;
  const { name, rating } = game.players.opponent;
  const date = new Date(game.playedAt).toLocaleDateString(code, { day: "numeric", month: "short" });
  const details = [siteName(game.site), game.timeControl && formatTimeControl(game.timeControl), date];

  return (
    <Link className="game-row" href={`/${game.site}/${game.id}#${encodeGame(game)}`}>
      <Board fen={game.positions.at(-1)} isFlipped={game.side === "black"} label="" />
      <span className="game-row__text">
        <b className={analysis ? "" : "quiet"}>{analysis ? describeHeadline(text, game, analysis) : t("notReadYet")}</b>
        <span>
          <b className={RESULT_TONES[game.result]}>{t(game.result)}</b> {name || t("opponentFallback")} {rating}
        </span>
        <small>{details.filter(Boolean).join(", ")}</small>
      </span>
    </Link>
  );
}
