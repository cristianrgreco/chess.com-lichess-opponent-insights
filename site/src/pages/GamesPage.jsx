import { useEffect, useMemo, useState } from "react";
import { encodeGame } from "@insights/handoff.js";
import { Board } from "@/components/Board.jsx";
import { Choices } from "@/components/Choices.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { Patterns } from "@/components/Patterns.jsx";
import { applyFilters, choicesOf, FILTERS } from "@/game/filters.js";
import { patternOf } from "@/game/patterns.js";
import { keyOf, readPlayers } from "@/games/saved.js";
import { PROBLEMS, readGames, SiteError } from "@/games/sites.js";
import { replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { useLookThrough } from "@/hooks/useLookThrough.js";
import { useText } from "@/hooks/useText.js";
import { describeHeadline, formatTimeControl, siteName } from "@/text/describe.js";

const MOST_GAMES = 30;
const SHORTEST_GAME = 10;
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
  return { games, problems };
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
      {found.games.length > 0 && <GameList games={found.games} />}
    </div>
  );
}

function GameList({ games }) {
  const { t } = useText();
  const { query } = useLocation();
  const lost = useMemo(
    () => games.filter(({ result, moves }) => result === "lost" && moves.length >= SHORTEST_GAME),
    [games],
  );
  const lookThrough = useLookThrough(lost);
  const storyOf = (game) => lookThrough.stories.get(keyOf(game));
  const chosen = Object.fromEntries([...FILTERS, "pattern", "sort"].map((name) => [name, query.get(name)]));
  const shown = applyFilters(games, chosen, storyOf);

  const names = { site: siteName, result: (result) => t(`filter_${result}`), ending: endingName, speed: speedName };
  const all = { result: "filterAll", ending: "filterAnyEnding", site: "filterBothSites", speed: "filterAnySpeed" };
  function endingName(ending) {
    return t(`ending_${ending}`);
  }
  function speedName(speed) {
    return t(`speed_${speed}`);
  }

  const visible = FILTERS.map((filter) => ({ filter, options: choicesOf(games, chosen, filter) })).filter(
    ({ filter, options }) => options.length > 1 && (filter !== "ending" || ["lost", "won"].includes(chosen.result)),
  );

  return (
    <>
      <Patterns
        total={lost.length}
        lookThrough={lookThrough}
        chosen={chosen.pattern}
        onChoose={(pattern) => replaceQuery({ pattern, result: pattern && "lost", ending: null })}
      />
      <div className="games__filters">
        {visible.map(({ filter, options }) => (
          <Choices
            key={filter}
            label={t(`filter_${filter}`)}
            all={t(all[filter])}
            options={options.map((option) => ({ ...option, name: names[filter](option.value) }))}
            value={chosen[filter]}
            onChoose={(value) =>
              replaceQuery({ [filter]: value, ...(filter === "result" && { ending: null, pattern: null }) })
            }
          />
        ))}
        {lookThrough.stories.size > 0 && (
          <Choices
            label={t("sort")}
            all={t("sort_newest")}
            options={[{ value: "lessons", name: t("sort_lessons") }]}
            value={chosen.sort}
            onChoose={(sort) => replaceQuery({ sort })}
          />
        )}
      </div>
      {shown.length === 0 ? (
        <p>{t("noMatches")}</p>
      ) : (
        <ul className="games__list">
          {shown.map((game) => (
            <li key={keyOf(game)}>
              <GameRow game={game} story={storyOf(game)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function GameRow({ game, story }) {
  const text = useText();
  const { t, tCount, code } = text;
  const { name, rating } = game.players.opponent;
  const date = new Date(game.playedAt).toLocaleDateString(code, { day: "numeric", month: "short" });
  const details = [
    siteName(game.site),
    game.timeControl && formatTimeControl(game.timeControl),
    tCount("moveCount", Math.ceil(game.moves.length / 2)),
    date,
  ];
  const outcome = ["checkmate", "resignation", "time"].includes(game.ending) && game.result !== "drew";

  return (
    <Link
      className={`game-row game-row--${RESULT_TONES[game.result] || "even"}`}
      href={`/${game.site}/${game.id}#${encodeGame(game)}`}
    >
      <Board fen={game.positions.at(-1)} isFlipped={game.side === "black"} label="" site={game.site} />
      <span className="game-row__text">
        <span className={`game-row__result ${RESULT_TONES[game.result]}`}>
          {outcome ? t(`row_${game.result}_${game.ending}`) : t(game.result)}
        </span>
        <b>
          {name || t("opponentFallback")}
          {rating && ` (${rating})`}
        </b>
        {story && (
          <span className="game-row__story">
            {describeHeadline(text, game, story)}
            <small>{t(`pattern_${patternOf(story)}`)}</small>
          </span>
        )}
        <small>{details.filter(Boolean).join(", ")}</small>
      </span>
    </Link>
  );
}
