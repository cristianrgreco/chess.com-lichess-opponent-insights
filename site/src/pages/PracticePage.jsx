import { useMemo, useState } from "react";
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
import { readAgain } from "@/library/background-reading.js";
import { FEWEST_GAMES, findKinds, findParts, findPosition, levelIn, PARTS, ratingsNow } from "@/library/parts.js";
import { opponentRating } from "@/library/play-out.js";
import { hasPlayers, readPlayedOut } from "@/storage/saved.js";
import { describePosition } from "@/text/describe-play.js";
import { siteName } from "@/text/describe.js";
import { countUse } from "@/usage/usage.js";
import "./PracticePage.css";

const MOSTLY = 0.9;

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
        <Training games={games} storyOf={storyOf} kinds={kinds} asked={asked} read={read} query={query} />
        <ReadingStatus library={library} />
      </>
    );
  }
  if (isReading && engineProblem) return <EngineProblem name={engineProblem} onTryAgain={readAgain} />;
  if (!isOpening && !isReading) return <TooFew read={read} />;
  return (
    <>
      <Message title={t("practice")}>{t("practiceWaiting")}</Message>
      <ReadingStatus library={library} />
    </>
  );
}

function TooFew({ read }) {
  const { t, tCount } = useText();
  const list = (
    <Link className="button" href={gamesAddress()}>
      {t("yourGames")}
    </Link>
  );
  return (
    <Message title={t("practice")} action={list}>
      {tCount("notEnough", read, { needed: FEWEST_GAMES })}
    </Message>
  );
}

const rotate = (list, place) => [...list.slice(place + 1), ...list.slice(0, Math.max(0, place))];

function Training({ games, storyOf, kinds, asked, read, query }) {
  const { t, tCount } = useText();
  const [pinned, setPinned] = useState(null);
  const [focus, setFocus] = useState(null);
  const kind = kinds.find(({ key }) => key === query.get("rating")) ?? kinds[0];
  const found = useMemo(() => (kind ? findParts(kind, storyOf) : null), [kind, storyOf]);
  const chosen = PARTS.includes(query.get("part")) ? query.get("part") : (asked?.part ?? found.lowest);
  const part = found?.parts.find((item) => item.part === chosen);
  const lists = useMemo(() => {
    const others = found?.parts.filter((other) => other !== part) ?? [];
    return [asked ? [asked] : [], part?.candidates ?? [], ...others.map(({ candidates }) => candidates)];
  }, [asked, part, found]);
  const { sorted, isPossible, problem, tryAgain } = useReachable(lists, { isPaused: query.has("play") });
  const [, { offered, next }] = sorted;

  const done = readPlayedOut();
  const isUndone = ({ key }) => !done.has(key);
  const first = offered.find(({ key }) => key === pinned && !done.has(key)) ?? offered.find(isUndone) ?? offered[0];
  const position = asked ?? first ?? next;
  if (first && pinned !== first.key) setPinned(first.key);

  const place = offered.findIndex(({ key }) => key === position?.key);
  const others = rotate(offered, place);
  const undone = others.find(isUndone);
  const verdict = position && isPossible(position);
  const isPlaying = query.has("play") && verdict === true;
  const wins = Number(query.get("wins") ?? 0);
  const level = position && levelIn(position.game, ratingsNow(games));
  const [opponent, harder] = [wins, wins + 1].map((won) => opponentRating(position?.game.site, level, won));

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

  const summary = (
    <>
      <div className="practice__heading">
        <h1>{t("practice")}</h1>
        {kind && <KindMenu kinds={kinds} kind={kind} />}
      </div>
      {found ? (
        <>
          <PartPicker found={found} chosen={chosen} takesFocus={focus === "picker"} onChoose={choosePart} />
          <Weakness part={part} found={found} kind={kind} />
        </>
      ) : (
        <p className="practice__part small">{tCount("notEnough", read, { needed: FEWEST_GAMES })}</p>
      )}
    </>
  );
  const mistakes = <MistakeList games={games} storyOf={storyOf} />;
  if (!position) {
    return (
      <div className="practice">
        {summary}
        <p>{t("noPositions")}</p>
        {mistakes}
      </div>
    );
  }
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
          <PositionCard
            position={position}
            verdict={verdict}
            problem={problem}
            rating={opponent}
            place={place}
            total={next || place === -1 ? 0 : offered.length}
            isDone={!isUndone(position)}
            takesFocus={focus === "card"}
            hasOthers={others.length > 0}
            onStart={start}
            onNext={() => redirect(addressFor(others[0], false))}
            onTryAgain={tryAgain}
          />
          {mistakes}
        </>
      }
      back={t("practice")}
      onStart={start}
      onBack={() => redirect(addressFor(position, false))}
      onNext={undone ? () => redirect(addressFor(undone, true)) : null}
      countDone={!next && offered.length > 1 && !undone ? offered.length : 0}
    />
  );
}

function nameKind(t, { site, speed }, hasBothSites) {
  return hasBothSites ? `${siteName(site)}, ${t(`speed_${speed}`).toLowerCase()}` : t(`speed_${speed}`);
}

function KindMenu({ kinds, kind }) {
  const { t } = useText();
  const hasBothSites = new Set(kinds.flatMap(({ games }) => games.map(({ site }) => site))).size > 1;
  const nameOf = (item) => (item.key === "all" ? t("allKinds") : `${nameKind(t, item, hasBothSites)} ${item.rating}`);
  if (kinds.length === 1) return <p>{nameOf(kind)}</p>;
  return (
    <span className="choices__select">
      <select
        className="choices__menu"
        aria-label={t("gameTypes")}
        value={kind.key}
        onChange={(event) => {
          countUse("chooseKind");
          replaceQuery({ rating: event.target.value, position: null, wins: null });
        }}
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

function Weakness({ part, found: { count, isClear, lowest, highest }, kind }) {
  const text = useText();
  const { t, tCount } = text;
  const { part: name } = part;
  const isWeakest = isClear && name === lowest;
  const isStrongest = isClear && name === highest;
  const title = !isClear ? "noWeakest" : isWeakest ? `weakest_${name}` : isStrongest ? `strongest_${name}` : null;
  const fact = describeFact(text, part);
  const isMixed = kind.key === "all";
  return (
    <section className="practice__part">
      {title && <h2>{t(title)}</h2>}
      {fact && <p>{fact}</p>}
      <p className="small">
        {tCount("partsFrom", count)}{" "}
        {isMixed &&
          t("comparedWith", {
            site: siteName(kind.site),
            speed: t(`speed_${kind.speed}`).toLowerCase(),
            rating: kind.rating,
          })}
      </p>
    </section>
  );
}

function describeFact({ t, tCount }, { part, white, black, ahead, kept }) {
  if (part === "opening") return white === null || black === null ? null : t("openingFact", { white, black });
  return ahead > 0 ? tCount(`${part}Fact`, ahead, { kept }) : null;
}

function PositionCard({ position, verdict, problem, rating, place, total, isDone, hasOthers, takesFocus, ...on }) {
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
    if (verdict === null) return { heading: t("checking"), sentences: [t("checkingWhy")], buttons: [] };
    if (!verdict) return { heading: t("tooHard"), sentences: [t("tooHardWhy")], buttons: [another] };
    return {
      ...describePosition(text, position, { rating, place, total, isDone }),
      buttons: [{ action: "start", label: t("playIt"), isMain: true }, another],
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
