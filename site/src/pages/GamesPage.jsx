import { useEffect, useMemo } from "react";
import { ChancesLine } from "@/components/Chart.jsx";
import { ChoiceMenu, Choices } from "@/components/Choices.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { GamesOutline } from "@/components/GamesOutline.jsx";
import { Link } from "@/components/Link.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { Patterns, PatternsOutline } from "@/components/Patterns.jsx";
import { RatingPanel } from "@/components/RatingPanel.jsx";
import { RatingTiles } from "@/components/RatingTiles.jsx";
import { PracticeLink } from "@/components/PracticeLink.jsx";
import { Usernames } from "@/components/Usernames.jsx";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { applyFilters, changesOf, choicesOf, FILTERS, readChosen, readPattern } from "@/library/filters.js";
import { countPatterns, ENOUGH_LOST, FEWEST_LOST } from "@/library/patterns.js";
import { findMilestone, pointsByPattern, ratingsIn } from "@/library/ratings.js";
import { useRatingHistory } from "@/library/rating-history.js";
import { countDue, findPuzzles } from "@/library/practice.js";
import { groupByTime, isRecent, recordOf } from "@/library/time-groups.js";
import { loadOlder, retry } from "@/library/library.js";
import { isReadable } from "@/library/lists.js";
import { findMarks, keyOf, readPractised } from "@/storage/saved.js";
import { useHasStockfish } from "@/hooks/useDownload.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { rememberGamesQuery, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { countUse } from "@/usage/usage.js";
import { useText } from "@/hooks/useText.js";
import { describeDecision, formatTimeControl, siteName } from "@/text/describe.js";
import { localeOf, sentenceCase } from "@/text/index.js";
import "./GamesPage.css";

const ALL = { result: "filterAll", ending: "filterAnyEnding", site: "filterBothSites", speed: "filterAnySpeed" };

export function GamesPage() {
  const { t } = useText();
  usePageTitle(t("yourGames"));
  const library = useLibrary();
  const { games, problems, isChecking, asking, isFirstTime, players } = library;
  const { query } = useLocation();
  const usernames = Object.fromEntries(players);

  useEffect(rememberGamesQuery, [query]);

  return (
    <div className="games">
      <div className="games__heading">
        <h1>{t("yourGames")}</h1>
        <Usernames usernames={usernames} asking={asking} />
      </div>
      {asking.size > 0 && !isFirstTime && (
        <p className="visually-hidden" role="status">
          {t("checkingGames")}
        </p>
      )}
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
            <PassingButton className="button" aria-disabled={isChecking} onClick={() => !isChecking && retry()}>
              {t("retry")}
            </PassingButton>
          )}
        </div>
      ))}
      {isFirstTime && <GamesOutline />}
      {players.length > 0 && !isChecking && games.length === 0 && problems.length === 0 && <p>{t("noGames")}</p>}
      {games.length > 0 && <GameList library={library} />}
    </div>
  );
}

function GameList({ library }) {
  const { t } = useText();
  const { query } = useLocation();
  const hasStockfish = useHasStockfish();
  const { games, storyOf, hasOlder, isLoadingOlder, olderProblem } = library;
  const chosen = readChosen(query);
  const { site, speed } = chosen;
  const lost = applyFilters(games, { site, speed, result: "lost" }, storyOf).filter(isReadable);
  const isTooFew = lost.length < FEWEST_LOST;
  const lostStories = lost.map(storyOf).filter(Boolean);
  const isTelling = lostStories.length >= FEWEST_LOST && lostStories.length >= Math.min(lost.length, ENOUGH_LOST);
  const willTell = !isTelling && !isTooFew && !library.engineProblem;
  const patterns =
    isTelling || (isTooFew && lostStories.length > 0 && chosen.pattern)
      ? countPatterns(lostStories, chosen.pattern)
      : [];
  const shown = applyFilters(games, chosen, storyOf);
  const marks = findMarks(shown);
  const statusOf = (game) => {
    if (storyOf(game) || !isReadable(game) || library.engineProblem) return null;
    return hasStockfish && library.beingRead.has(keyOf(game)) ? "reading" : "waiting";
  };
  const pattern = readPattern(query);
  const puzzles = useMemo(() => findPuzzles(games, storyOf, pattern), [games, storyOf, pattern]);
  const due = countDue(puzzles, readPractised());
  const canPractise = puzzles.length > 0;
  const history = useRatingHistory(library.players);
  const ratings = ratingsIn(games, history);
  const rating = ratings.find((item) => item.site === site && item.speed === speed);
  const milestones = new Map(ratings.map(findMilestone).flatMap((found) => (found?.game ? [[found.game, found]] : [])));
  const names = {
    site: siteName,
    result: (result) => t(`filter_${result}`),
    ending: (ending) => t(`ending_${ending}`),
    speed: (speed) => t(`speed_${speed}`),
  };
  const isTile = (filter) => ratings.length > 0 && ["site", "speed"].includes(filter);
  const visible = FILTERS.filter((filter) => !isTile(filter))
    .map((filter) => ({
      filter,
      options: choicesOf(games, chosen, filter, storyOf).filter(
        ({ value, count }) => count > 0 || value === chosen[filter],
      ),
    }))
    .filter(
      ({ filter, options }) =>
        (options.length > 1 || chosen[filter]) && (filter !== "ending" || ["lost", "won"].includes(chosen.result)),
    );
  const choosePattern = (pattern) => {
    countUse("choosePattern");
    replaceQuery({ pattern, result: pattern && "lost", ending: null, away: null });
  };

  return (
    <>
      {ratings.length > 0 && (
        <RatingTiles
          ratings={ratings}
          chosen={rating?.key}
          missing={["chesscom", "lichess"].filter((name) => !library.players.some(([known]) => known === name))}
          onChoose={(picked) => {
            countUse("chooseFilter");
            replaceQuery({ site: picked?.site, speed: picked?.speed, pattern: null, away: null, range: null });
          }}
        />
      )}
      {rating && (
        <RatingPanel
          rating={rating}
          storyOf={storyOf}
          range={query.get("range")}
          onRange={(range) => replaceQuery({ range })}
          isAway={chosen.away}
          onAway={(isAway) => replaceQuery({ away: isAway && "1", result: null, ending: null, pattern: null })}
          hasLosses
        />
      )}
      {willTell && !chosen.away && <PatternsOutline />}
      {patterns.length > 0 && !chosen.away && (
        <Patterns
          patterns={patterns}
          points={pointsByPattern(rating ? [rating] : ratings, storyOf)}
          lost={lostStories.length}
          chosen={chosen.pattern}
          canPractise={canPractise}
          due={due}
          onChoose={choosePattern}
        />
      )}
      {patterns.length === 0 && (isTelling || isTooFew) && canPractise && (
        <div className="buttons">
          <PracticeLink isMain />
        </div>
      )}
      <div className="games__filters">
        {visible.map(({ filter, options }) => {
          const Control = filter === "result" ? Choices : ChoiceMenu;
          return (
            <Control
              key={filter}
              label={t(`filter_${filter}`)}
              all={t(ALL[filter])}
              options={options.map((option) => ({ ...option, name: names[filter](option.value) }))}
              value={chosen[filter]}
              onChoose={(value) => {
                countUse("chooseFilter");
                replaceQuery(changesOf(filter, value));
              }}
            />
          );
        })}
        {lost.length > 0 && (
          <ChoiceMenu
            label={t("sort")}
            all={t("sort_newest")}
            options={[{ value: "lessons", name: t("sort_lessons") }]}
            value={chosen.sort}
            onChoose={(sort) => {
              countUse("sortGames");
              replaceQuery({ sort });
            }}
          />
        )}
      </div>
      {shown.length === 0 && <p>{t("noMatches")}</p>}
      {chosen.sort === "lessons" ? (
        <Rows games={shown} storyOf={storyOf} marks={marks} statusOf={statusOf} milestones={milestones} />
      ) : (
        groupByTime(shown).map((group) => (
          <TimeGroup
            key={group.name}
            statusOf={statusOf}
            milestones={milestones}
            group={group}
            storyOf={storyOf}
            marks={marks}
            isFiltered={Boolean(chosen.result)}
          />
        ))
      )}
      {hasOlder && (
        <PassingButton
          className="button games__older"
          aria-disabled={isLoadingOlder}
          onClick={() => !isLoadingOlder && loadOlder()}
        >
          {t(isLoadingOlder ? "loadingOlder" : "loadOlder")}
        </PassingButton>
      )}
      {olderProblem && !isLoadingOlder && <p role="alert">{t(`problem_${olderProblem}`)}</p>}
      <ReadingStatus library={library} />
    </>
  );
}

function TimeGroup({ group: { name, games }, storyOf, marks, statusOf, milestones, isFiltered }) {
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
      <Rows
        games={games}
        storyOf={storyOf}
        marks={marks}
        statusOf={statusOf}
        milestones={milestones}
        isToday={["today", "yesterday"].includes(name)}
      />
    </section>
  );
}

const Rows = ({ games, storyOf, marks, statusOf, milestones, isToday = false }) => (
  <ul className="games__list">
    {games.map((game) => (
      <li key={keyOf(game)}>
        <ListedGame
          game={game}
          story={storyOf(game)}
          mark={marks.get(game)}
          status={statusOf(game)}
          milestone={milestones.get(game)}
          isToday={isToday}
        />
      </li>
    ))}
  </ul>
);

function ListedGame({ game, story, mark, status, milestone, isToday }) {
  const text = useText();
  const { t, tCount, code } = text;
  const played = new Date(game.playedAt);
  const time = { hour: "2-digit", minute: "2-digit" };
  const when = isToday
    ? played.toLocaleTimeString(localeOf(code), time)
    : isRecent(game.playedAt)
      ? played.toLocaleString(localeOf(code), { weekday: "short", ...time })
      : played.toLocaleDateString(localeOf(code), { day: "numeric", month: "short" });

  return (
    <GameRow
      game={game}
      story={story}
      mark={mark}
      note={
        milestone &&
        t(milestone.since ? "milestoneRow" : "milestoneRowBest", {
          rating: milestone.rating,
          date: new Date(milestone.since).toLocaleDateString(localeOf(code), { day: "numeric", month: "long" }),
        })
      }
    >
      <span className="game-row__why">
        {story && describeDecision(text, game, story).sentences[0]}
        {status && (
          <span className={`game-row__status game-row__status--${status}`}>
            <span className="game-row__status-icon" aria-hidden="true" />
            <span>{t(status === "reading" ? "rowReading" : "rowWaiting")}</span>
          </span>
        )}
      </span>
      <span className="game-row__chances" aria-hidden="true">
        {story && <ChancesLine chances={story.chances} plies={game.moves.length} />}
      </span>
      <span className="game-row__details">
        <span>
          {[siteName(game.site), game.timeControl && formatTimeControl(game.timeControl)].filter(Boolean).join(", ")}
        </span>
        <small>
          {tCount("moveCount", Math.ceil(game.moves.length / 2))}, {when}
        </small>
      </span>
    </GameRow>
  );
}
