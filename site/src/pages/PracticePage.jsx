import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/Card.jsx";
import { PartPicker } from "@/components/PartPicker.jsx";
import { Link } from "@/components/Link.jsx";
import { Message } from "@/components/Message.jsx";
import { MistakeList } from "@/components/MistakeList.jsx";
import { PlayOut } from "@/components/PlayOut.jsx";
import { EngineProblem } from "@/components/Problem.jsx";
import { ReadingStatus } from "@/components/ReadingStatus.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { gamesAddress, navigate, redirect, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useReachable } from "@/hooks/useReachable.js";
import { useText } from "@/hooks/useText.js";
import { holdReading, readAgain } from "@/library/background-reading.js";
import {
  FEWEST_GAMES,
  findKinds,
  findParts,
  findPosition,
  findRated,
  levelIn,
  PARTS,
  ratingsNow,
} from "@/library/parts.js";
import { goalOf, opponentRating } from "@/library/play-out.js";
import { hasPlayers, readPlayedOut } from "@/storage/saved.js";
import { describePosition } from "@/text/describe-play.js";
import { siteName } from "@/text/describe.js";
import { countUse } from "@/usage/usage.js";
import "./PracticePage.css";

const MOSTLY = 0.9;
const NOTHING_TO_PLAY = {
  key: "",
  part: "opening",
  ply: 0,
  before: 50,
  chances: [50],
  goal: goalOf({ part: "opening", before: 50 }),
  game: {
    players: { you: {}, opponent: {} },
    side: "white",
    moves: [],
    positions: ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"],
  },
};

export function PracticePage() {
  const { t } = useText();
  usePageTitle(t("practice"));
  const library = useLibrary();
  const { games, storyOf, read, readable, isChecking, areStoriesReady, engineProblem } = library;
  const { query } = useLocation();
  const askedKey = query.get("position");
  const asked = useMemo(() => findPosition(games, storyOf, askedKey), [games, storyOf, askedKey]);
  const isOpening = (hasPlayers() && !areStoriesReady) || (games.length === 0 && isChecking);
  const [isWaiting, setIsWaiting] = useState(false);
  const isReading = read < readable * (isWaiting ? 1 : MOSTLY);
  if (isReading !== isWaiting) setIsWaiting(isReading);
  const kinds = useMemo(() => (isReading ? [] : findKinds(games, storyOf)), [isReading, games, storyOf]);
  if (asked || kinds.length > 0) {
    return (
      <>
        <Training games={games} storyOf={storyOf} kinds={kinds} given={asked} isReading={isReading} query={query} />
        <ReadingStatus library={library} />
      </>
    );
  }
  if (isReading && engineProblem) return <EngineProblem name={engineProblem} onTryAgain={readAgain} />;
  if (!isOpening && !isReading) return <TooFew count={findRated(games, storyOf).length} />;
  return (
    <>
      <Message title={t("practice")}>{t("practiceWaiting")}</Message>
      <ReadingStatus library={library} />
    </>
  );
}

function TooFew({ count }) {
  const { t, tCount } = useText();
  const list = (
    <Link className="button" href={gamesAddress()}>
      {t("yourGames")}
    </Link>
  );
  return (
    <Message title={t("practice")} action={list}>
      {tCount("notEnough", count, { needed: FEWEST_GAMES })}
    </Message>
  );
}

const rotate = (list, place) => [...list.slice(place + 1), ...list.slice(0, Math.max(0, place))];

function Training({ games, storyOf, kinds, given, isReading, query }) {
  const { t, tCount } = useText();
  const [pinned, setPinned] = useState(null);
  const [focus, setFocus] = useState(null);
  const kind = kinds.find(({ key }) => key === query.get("rating")) ?? kinds[0];
  const found = useMemo(() => (kind ? findParts(kind, storyOf) : null), [kind, storyOf]);
  const chosen = PARTS.includes(query.get("part")) ? query.get("part") : (given?.part ?? found.lowest);
  const part = found?.parts.find((item) => item.part === chosen);
  const asked = part?.candidates.find(({ key }) => key === given?.key) ?? given;
  const isMixed = !kind || kind.key === "all";
  const lists = useMemo(() => {
    const others = found?.parts.filter((other) => other !== part) ?? [];
    return [asked ? [asked] : [], part?.candidates ?? [], ...others.map(({ candidates }) => candidates)];
  }, [asked, part, found]);
  const { sorted, isPossible, problem, tryAgain } = useReachable(lists, query.has("play") ? asked : null);
  const [, { offered, next }] = sorted;

  const done = readPlayedOut();
  const isUndone = ({ key }) => !done.has(key);
  const first = offered.find(({ key }) => key === pinned && !done.has(key)) ?? offered.find(isUndone) ?? offered[0];
  const position = asked ?? first ?? next ?? NOTHING_TO_PLAY;
  if (first && pinned !== first.key) setPinned(first.key);

  const place = offered.findIndex(({ key }) => key === position.key);
  const others = rotate(offered, place);
  const undone = others.find(isUndone);
  const verdict = isPossible(position);
  const isAskedUnchecked = Boolean(asked) && verdict === null && !problem;
  useEffect(() => (isAskedUnchecked ? holdReading() : undefined), [isAskedUnchecked]);
  const isPlaying = query.has("play") && position === asked && verdict === true;
  const wins = Number(query.get("wins") ?? 0);
  const level = levelIn(position.game, ratingsNow(games));
  const [opponent, harder] = [wins, wins + 1].map((won) => opponentRating(position.game.site, level, won));

  const addressFor = ({ key }, isStarting) =>
    `/practice?${new URLSearchParams({
      ...(query.has("rating") && { rating: query.get("rating") }),
      part: chosen,
      position: key,
      ...(isStarting && { play: "1" }),
    })}`;
  const start = () => {
    setFocus("card");
    navigate(addressFor(position, true));
  };
  const choosePart = (name) => {
    countUse("choosePart");
    setFocus("picker");
    replaceQuery({ part: name, position: null, play: null, wins: null });
  };

  const chooseKind = (key) => {
    countUse("chooseKind");
    setFocus(null);
    replaceQuery({ rating: key, position: null, wins: null });
  };
  const goBack = () => {
    setFocus("card");
    redirect(addressFor(position, false));
  };

  const summary = (
    <>
      <div className="practice__heading">
        <h1>{t("practice")}</h1>
        {kind && <KindMenu kinds={kinds} kind={kind} onChoose={chooseKind} />}
      </div>
      {found ? (
        <>
          <PartPicker
            title={t(isMixed ? "partRatings_all" : "partRatings", nameRating(t, kind))}
            found={found}
            chosen={chosen}
            takesFocus={focus === "picker"}
            onChoose={choosePart}
          />
          <Weakness part={part} found={found} />
        </>
      ) : (
        <p className="practice__part small">
          {isReading
            ? t("ratingsWaiting")
            : tCount("notEnough", findRated(games, storyOf).length, { needed: FEWEST_GAMES })}
        </p>
      )}
    </>
  );
  const mistakes = isMixed ? (
    <MistakeList games={games} storyOf={storyOf} />
  ) : (
    <MistakeList games={kind.games} storyOf={storyOf} filters={{ site: kind.site, speed: kind.speed }} />
  );
  return (
    <PlayOut
      position={position}
      canStart={verdict === true}
      isPlaying={isPlaying}
      rating={opponent}
      harder={harder > opponent ? harder : null}
      onHarder={() => replaceQuery({ wins: String(wins + 1) })}
      before={
        <>
          {summary}
          {position === NOTHING_TO_PLAY ? (
            <Card heading={t("noPositions")} sentences={[t("noPositionsWhy")]} buttons={[]} />
          ) : (
            <PositionCard
              position={position}
              verdict={verdict}
              problem={problem}
              rating={opponent}
              site={isMixed && hasBothSites(kinds) ? siteName(position.game.site) : null}
              place={place}
              total={next || place === -1 ? 0 : offered.length}
              isDone={!isUndone(position)}
              takesFocus={focus === "card"}
              hasOthers={others.length > 0}
              onStart={start}
              onNext={() => redirect(addressFor(others[0], false))}
              onTryAgain={tryAgain}
            />
          )}
          {mistakes}
        </>
      }
      back={t("practice")}
      onStart={start}
      onBack={goBack}
      onNext={undone ? () => redirect(addressFor(undone, true)) : null}
      countDone={!next && offered.length > 1 && !undone ? offered.length : 0}
    />
  );
}

const hasBothSites = (kinds) => new Set(kinds.flatMap(({ games }) => games.map(({ site }) => site))).size > 1;
const nameRating = (t, { site, speed, rating }) => ({
  rating,
  site: siteName(site),
  speed: t(`speed_${speed}`).toLowerCase(),
});

function nameKind(t, kind, isSiteNamed) {
  const { site, speed } = nameRating(t, kind);
  return isSiteNamed ? `${site}, ${speed}` : t(`speed_${kind.speed}`);
}

function KindMenu({ kinds, kind, onChoose }) {
  const { t } = useText();
  const isSiteNamed = hasBothSites(kinds);
  const nameOf = (item) => (item.key === "all" ? t("allKinds") : `${nameKind(t, item, isSiteNamed)} ${item.rating}`);
  if (kinds.length === 1) return <p>{nameOf(kind)}</p>;
  return (
    <span className="choices__select">
      <select
        className="choices__menu"
        aria-label={t("gameTypes")}
        value={kind.key}
        onChange={(event) => onChoose(event.target.value)}
      >
        {kinds.map((item) => (
          <option key={item.key} value={item.key}>
            {nameOf(item)}
          </option>
        ))}
      </select>
    </span>
  );
}

function Weakness({ part, found: { count, weakest, strongest } }) {
  const text = useText();
  const { t, tCount } = text;
  const { part: name } = part;
  const stands = { [weakest]: `weakest_${name}`, [strongest]: `strongest_${name}` };
  const title = weakest || strongest ? stands[name] : "noWeakest";
  const fact = describeFact(text, part);
  return (
    <section className="practice__part">
      {title && <h2>{t(title)}</h2>}
      {fact && <p>{fact}</p>}
      <p className="small">{tCount("partsFrom", count)}</p>
    </section>
  );
}

function describeFact({ t, tCount }, { part, white, black, ahead, kept }) {
  if (part === "opening") return white === null || black === null ? null : t("openingFact", { white, black });
  return ahead > 0 ? tCount(`${part}Fact`, ahead, { kept }) : null;
}

function PositionCard({
  position,
  verdict,
  problem,
  rating,
  site,
  place,
  total,
  isDone,
  hasOthers,
  takesFocus,
  ...on
}) {
  const text = useText();
  const { t } = text;
  const another = hasOthers && { action: "next", label: t("anotherOne") };
  const describeState = () => {
    if (problem) {
      return {
        heading: t(`problem_${problem}`),
        sentences: [t(`problem_${problem}Why`)],
        buttons: [problem === "download" && { action: "tryAgain", label: t("tryRequestAgain"), isMain: true }],
      };
    }
    if (verdict === false) return { heading: t("tooHard"), sentences: [t("tooHardWhy")], buttons: [another] };
    return {
      ...describePosition(text, position, { rating, site, place, total, isDone, isChecked: verdict }),
      buttons: [
        { action: "start", label: t(verdict ? "playIt" : "checking"), isMain: true, isWaiting: !verdict },
        another,
      ],
    };
  };
  const { buttons, ...card } = describeState();
  return (
    <Card
      {...card}
      buttons={buttons.filter(Boolean)}
      takesFocus={takesFocus}
      actions={{ start: on.onStart, next: on.onNext, tryAgain: on.onTryAgain }}
      onPress={() => {}}
    />
  );
}
