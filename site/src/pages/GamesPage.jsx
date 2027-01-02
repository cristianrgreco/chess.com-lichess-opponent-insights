import { useEffect, useMemo, useState } from "react";
import { ChancesLine } from "@/components/Chart.jsx";
import { ChoiceMenu, Choices } from "@/components/Choices.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { GamesOutline } from "@/components/GamesOutline.jsx";
import { Hint } from "@/components/Hint.jsx";
import { Link } from "@/components/Link.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { Patterns } from "@/components/Patterns.jsx";
import { BlankPracticeLink, PracticeLink } from "@/components/PracticeLink.jsx";
import { Usernames } from "@/components/Usernames.jsx";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { applyFilters, changesOf, choicesOf, FILTERS, gamesReplayed, readChosen } from "@/library/filters.js";
import { countDue, findPuzzles, hasPuzzles, mayFindMore } from "@/library/practice.js";
import { groupByTime, isRecent, recordOf } from "@/library/time-groups.js";
import { loadOlder, retry } from "@/library/library.js";
import { isReadable } from "@/library/lists.js";
import { findMarks, keyOf, readPractised } from "@/storage/saved.js";
import { useHasStockfish } from "@/hooks/useDownload.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { rememberGamesQuery, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { isFact } from "@/library/level.js";
import { HASTY } from "@/library/patterns.js";
import { useComparisons } from "@/hooks/useComparisons.js";
import { useMistakes } from "@/hooks/useMistakes.js";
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
  const { games, problems, isChecking, asking, isFirstTime, players, mayBeMissingGames } = library;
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
      {isFirstTime && <GamesOutline mayBeMissing={Boolean(usernames.chesscom)} />}
      {players.length > 0 && !isChecking && games.length === 0 && problems.length === 0 && (
        <div className="games__none">
          <p>{t("noGames")}</p>
          {mayBeMissingGames && <MissingGames />}
        </div>
      )}
      {games.length > 0 && !isFirstTime && <GameList library={library} />}
    </div>
  );
}

function GameList({ library }) {
  const { t } = useText();
  const { query } = useLocation();
  const hasStockfish = useHasStockfish();
  const { games, storyOf, hasOlder, isLoadingOlder, olderProblem, engineProblem } = library;
  const chosen = readChosen(query);
  const { hasLost, isWaiting, mistakes, from } = useMistakes(library, chosen);
  const shown = applyFilters(games, chosen, storyOf);
  const marks = findMarks(shown);
  const mayBeMissing = library.mayBeMissingGames && chosen.site !== "lichess";
  const statusOf = (game) => {
    if (storyOf(game) || !isReadable(game) || engineProblem) return null;
    return hasStockfish && library.beingRead.has(keyOf(game)) ? "reading" : "waiting";
  };
  const { pattern, site, speed } = chosen;
  const replayed = useMemo(() => gamesReplayed(games, { site, speed }), [games, site, speed]);
  const puzzles = useMemo(() => findPuzzles(replayed, storyOf, pattern), [replayed, storyOf, pattern]);
  const due = countDue(puzzles, readPractised());
  const isBroken = engineProblem === "engine";
  const isLooking = !isBroken && mayFindMore(replayed, storyOf);
  const { facts, startsWithFacts } = useComparisons(library, replayed, chosen, {
    isWaiting,
    hasMistakes: mistakes.length > 0,
  });
  const canPractise = puzzles.length > 0;
  const areCardsComing = isWaiting && !engineProblem;
  const gamesChosen = `${site} ${speed}`;
  const [offeredFor, setOfferedFor] = useState(null);
  const isOffered = canPractise && (offeredFor === gamesChosen || !areCardsComing);
  if (isOffered && offeredFor !== gamesChosen) setOfferedFor(gamesChosen);
  const [hasPlace, setHasPlace] = useState(hasPuzzles(games, storyOf));
  if (!hasPlace && !isBroken && mayFindMore(games, storyOf)) setHasPlace(true);
  const practised = mistakes.length > 0 ? pattern : null;
  const blankLink = hasPlace && <BlankPracticeLink pattern={practised} isHidden={!isLooking} />;
  const hasMistakes = isWaiting || mistakes.length > 0 || facts.length > 0 || canPractise || isLooking;
  const names = {
    site: siteName,
    result: (result) => t(`filter_${result}`),
    ending: (ending) => t(`ending_${ending}`),
    speed: (speed) => t(`speed_${speed}`),
  };
  const visible = FILTERS.map((filter) => ({
    filter,
    options: choicesOf(games, chosen, filter, storyOf).filter(
      ({ value, count }) => count > 0 || value === chosen[filter],
    ),
  })).filter(
    ({ filter, options }) =>
      (options.length > 1 || chosen[filter] || (chosen.fact && filter === "result")) &&
      (filter !== "ending" || ["lost", "won"].includes(chosen.result)),
  );
  const choosePattern = (pattern) => {
    countUse(isFact(pattern ?? chosen.fact) ? "chooseAverage" : "choosePattern");
    if (pattern === HASTY) countUse("chooseHasty");
    replaceQuery({ pattern, result: pattern && !isFact(pattern) ? "lost" : null, ending: null });
  };

  return (
    <>
      {(hasMistakes || (hasPlace && !isBroken)) && (
        <Patterns
          isWaiting={isWaiting}
          isStopped={Boolean(engineProblem)}
          isEmpty={!hasMistakes}
          patterns={mistakes}
          lost={from}
          gamesChosen={gamesChosen}
          chosen={chosen.pattern ?? chosen.fact}
          facts={facts}
          startsWithFacts={startsWithFacts}
          due={due}
          onChoose={choosePattern}
          practiceLink={isOffered ? <PracticeLink pattern={practised} site={site} speed={speed} isMain /> : blankLink}
        />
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
        {hasLost && (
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
        <Rows games={shown} storyOf={storyOf} marks={marks} statusOf={statusOf} />
      ) : (
        groupByTime(shown).map((group, i) => (
          <TimeGroup
            key={group.name}
            statusOf={statusOf}
            group={group}
            mayBeMissing={mayBeMissing && i === 0}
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

function MissingGames() {
  const { t } = useText();
  return <Hint label={t("missingGame")}>{t("missingGameWhy")}</Hint>;
}

function TimeGroup({ group: { name, games }, mayBeMissing, storyOf, marks, statusOf, isFiltered }) {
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
        {mayBeMissing && <MissingGames />}
      </div>
      <Rows
        games={games}
        storyOf={storyOf}
        marks={marks}
        statusOf={statusOf}
        isToday={["today", "yesterday"].includes(name)}
      />
    </section>
  );
}

const Rows = ({ games, storyOf, marks, statusOf, isToday = false }) => (
  <ul className="games__list">
    {games.map((game) => (
      <li key={keyOf(game)}>
        <ListedGame
          game={game}
          story={storyOf(game)}
          mark={marks.get(game)}
          status={statusOf(game)}
          isToday={isToday}
        />
      </li>
    ))}
  </ul>
);

function ListedGame({ game, story, mark, status, isToday }) {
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
    <GameRow game={game} story={story} mark={mark}>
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
