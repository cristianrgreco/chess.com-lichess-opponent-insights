import { useEffect } from "react";
import { encodeGame } from "@insights/handoff.js";
import { Board } from "@/components/Board.jsx";
import { Choices } from "@/components/Choices.jsx";
import { GamesOutline, PatternsOutline } from "@/components/GamesOutline.jsx";
import { Link } from "@/components/Link.jsx";
import { FEWEST_LOST, Patterns } from "@/components/Patterns.jsx";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { applyFilters, choicesOf, FILTERS, readChosen } from "@/game/filters.js";
import { countPatterns, patternOf } from "@/game/patterns.js";
import { countDue, findPuzzles } from "@/game/practice.js";
import { groupByTime, isRecent, recordOf } from "@/game/time-groups.js";
import { isReadable, loadOlder, retry } from "@/games/library.js";
import { findViewed, keyOf, readPractised } from "@/games/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { rememberGamesQuery, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import { describeHeadline, describeOpponent, describeResult, formatTimeControl, siteName } from "@/text/describe.js";
import { localeOf, sentenceCase } from "@/text/index.js";

const RESULT_TONES = { won: "good", lost: "bad", drew: "" };
const ALL = { result: "filterAll", ending: "filterAnyEnding", site: "filterBothSites", speed: "filterAnySpeed" };

export function GamesPage() {
  const { t } = useText();
  usePageTitle(t("yourGames"));
  const library = useLibrary();
  const { games, problems, isChecking, isFirstTime, players } = library;
  const { query } = useLocation();
  const usernames = Object.fromEntries(players);

  useEffect(rememberGamesQuery, [query]);

  return (
    <div className="games">
      <div className="games__heading">
        <h1>{t("yourGames")}</h1>
        <ReadingStatus library={library} />
        <Link href="/?change=1">{t("changePlayers")}</Link>
      </div>
      {problems.map(({ site, problem }) => (
        <div key={site} className="notice">
          <p>
            <b>{siteName(site)}:</b>{" "}
            {problem === "notFound"
              ? `${t("problem_player", { username: usernames[site] })}. ${t("problem_playerWhy")}`
              : `${t(`problem_${problem}`)}. ${t(`problem_${problem}Why`)}`}
          </p>
          {problem === "notFound" ? (
            <Link className="button button--main" href="/?change=1">
              {t("changeUsername")}
            </Link>
          ) : (
            <button type="button" className="button" disabled={isChecking} onClick={retry}>
              {t("retry")}
            </button>
          )}
        </div>
      ))}
      {isFirstTime && <GamesOutline />}
      {!isChecking && games.length === 0 && problems.length === 0 && <p>{t("noGames")}</p>}
      {games.length > 0 && <GameList library={library} />}
    </div>
  );
}

function GameList({ library }) {
  const { t } = useText();
  const { query } = useLocation();
  const { games, storyOf, hasOlder, isLoadingOlder, olderProblem } = library;
  const lost = games.filter((game) => game.result === "lost" && isReadable(game));
  const lostStories = lost.map(storyOf).filter(Boolean);
  const patterns = lostStories.length >= FEWEST_LOST ? countPatterns(lostStories) : [];
  const chosen = readChosen(query);
  const shown = applyFilters(games, chosen, storyOf);
  const viewed = findViewed(shown);
  const puzzles = findPuzzles(games, storyOf, chosen.pattern);
  const due = countDue(puzzles, readPractised());
  const practice = puzzles.length > 0 ? `/practice${chosen.pattern ? `?pattern=${chosen.pattern}` : ""}` : null;
  const names = {
    site: siteName,
    result: (result) => t(`filter_${result}`),
    ending: (ending) => t(`ending_${ending}`),
    speed: (speed) => t(`speed_${speed}`),
  };
  const visible = FILTERS.map((filter) => ({
    filter,
    options: choicesOf(games, chosen, filter).filter(({ value, count }) => count > 0 || value === chosen[filter]),
  })).filter(
    ({ filter, options }) =>
      (options.length > 1 || chosen[filter]) && (filter !== "ending" || ["lost", "won"].includes(chosen.result)),
  );
  const choosePattern = (pattern) => replaceQuery({ pattern, result: pattern && "lost", ending: null });

  return (
    <>
      {patterns.length > 0 && (
        <Patterns patterns={patterns} chosen={chosen.pattern} practice={practice} due={due} onChoose={choosePattern} />
      )}
      {patterns.length === 0 && lost.length >= FEWEST_LOST && lostStories.length < lost.length && <PatternsOutline />}
      <div className="games__filters">
        {visible.map(({ filter, options }) => (
          <Choices
            key={filter}
            label={t(`filter_${filter}`)}
            all={t(ALL[filter])}
            options={options.map((option) => ({ ...option, name: names[filter](option.value) }))}
            value={chosen[filter]}
            onChoose={(value) =>
              replaceQuery({ [filter]: value, ...(filter === "result" && { ending: null, pattern: null }) })
            }
          />
        ))}
        {lostStories.length > 0 && (
          <Choices
            label={t("sort")}
            all={t("sort_newest")}
            options={[{ value: "lessons", name: t("sort_lessons") }]}
            value={chosen.sort}
            onChoose={(sort) => replaceQuery({ sort })}
          />
        )}
      </div>
      {shown.length === 0 && <p>{t("noMatches")}</p>}
      {chosen.sort === "lessons" ? (
        <Rows games={shown} storyOf={storyOf} viewed={viewed} />
      ) : (
        groupByTime(shown).map((group) => (
          <TimeGroup
            key={group.name}
            group={group}
            storyOf={storyOf}
            viewed={viewed}
            isFiltered={Boolean(chosen.result)}
          />
        ))
      )}
      {hasOlder && (
        <button type="button" className="button games__older" disabled={isLoadingOlder} onClick={loadOlder}>
          {t(isLoadingOlder ? "loadingOlder" : "loadOlder")}
        </button>
      )}
      {olderProblem && !isLoadingOlder && <p role="alert">{t(`problem_${olderProblem}`)}</p>}
    </>
  );
}

function TimeGroup({ group: { name, games }, storyOf, viewed, isFiltered }) {
  const { t, tCount, has, code } = useText();
  const [year, month] = name.split("-").map(Number);
  const title = has(`group_${name}`)
    ? t(`group_${name}`)
    : sentenceCase(
        new Date(year, month - 1).toLocaleDateString(localeOf(code), {
          month: "long",
          ...(year !== new Date().getFullYear() && { year: "numeric" }),
        }),
      );
  const { drew, ...record } = recordOf(games);

  return (
    <section className="games__group">
      <div className="games__group-heading">
        <h2>{title}</h2>
        <span>
          {isFiltered
            ? tCount("groupCount", games.length)
            : `${t("record", record)}${drew > 0 ? t("recordDrawn", { drew }) : ""}`}
        </span>
      </div>
      <Rows games={games} storyOf={storyOf} viewed={viewed} isToday={["today", "yesterday"].includes(name)} />
    </section>
  );
}

const Rows = ({ games, storyOf, viewed, isToday = false }) => (
  <ul className="games__list">
    {games.map((game) => (
      <li key={keyOf(game)}>
        <GameRow game={game} story={storyOf(game)} isViewed={viewed.has(game)} isToday={isToday} />
      </li>
    ))}
  </ul>
);

function GameRow({ game, story, isViewed, isToday }) {
  const text = useText();
  const { t, tCount, code } = text;
  const outcome = describeResult(text, game);
  const headline = story ? describeHeadline(text, game, story) : outcome;
  const played = new Date(game.playedAt);
  const time = { hour: "2-digit", minute: "2-digit" };
  const when = isToday
    ? played.toLocaleTimeString(localeOf(code), time)
    : isRecent(game.playedAt)
      ? played.toLocaleString(localeOf(code), { weekday: "short", ...time })
      : played.toLocaleDateString(localeOf(code), { day: "numeric", month: "short" });

  return (
    <Link
      className={`game-row game-row--${RESULT_TONES[game.result] || "even"}`}
      href={`/${game.site}/${game.id}#${encodeGame(game)}`}
    >
      <Board fen={game.positions.at(-1)} isFlipped={game.side === "black"} label="" site={game.site} />
      <span className="game-row__text">
        <b>{headline}</b>
        <span>
          {story && <b className={`game-row__result ${RESULT_TONES[game.result]}`}>{outcome} </b>}
          {describeOpponent(text, game)}
        </span>
      </span>
      <span className="game-row__pattern">{story && game.result === "lost" && t(`pattern_${patternOf(story)}`)}</span>
      <span className="game-row__details">
        <span>
          {siteName(game.site)}, {game.timeControl && formatTimeControl(game.timeControl)}
        </span>
        <small>
          {tCount("moveCount", Math.ceil(game.moves.length / 2))}, {when}
          {isViewed && `, ${t("viewed")}`}
        </small>
      </span>
    </Link>
  );
}
