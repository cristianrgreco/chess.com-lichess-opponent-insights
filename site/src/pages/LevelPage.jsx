import { Card } from "@/components/Card.jsx";
import { LevelPicker } from "@/components/LevelPicker.jsx";
import { Message } from "@/components/Message.jsx";
import { PlayOut } from "@/components/PlayOut.jsx";
import { MistakeList } from "@/components/MistakeList.jsx";
import { goalOf, GOALS, opponentRating, readDone } from "@/library/play-out.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { addressOf, navigate, redirect, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import {
  countRead,
  FEWEST_GAMES,
  findKinds,
  findParts,
  findPosition,
  levelIn,
  PARTS,
  ratingsNow,
} from "@/library/parts.js";
import { siteName } from "@/text/describe.js";
import { moveNumber } from "@insights/board.js";
import "./LevelPage.css";

export function LevelPage() {
  const { t, tCount } = useText();
  usePageTitle(t("level"));
  const { games, storyOf } = useLibrary();
  const { query } = useLocation();
  const kinds = findKinds(games, storyOf);
  const kind = kinds.find(({ key }) => key === query.get("rating")) ?? kinds[0];
  const found = kind ? findParts(kind, storyOf) : null;
  const asked = findPosition(games, storyOf, query.get("position"));
  if (!found && !asked) {
    return (
      <Message title={t("level")}>{tCount("notEnough", countRead(games, storyOf), { needed: FEWEST_GAMES })}</Message>
    );
  }
  const chosen = PARTS.includes(query.get("part")) ? query.get("part") : (found?.lowest ?? asked.part);
  const part = found?.parts.find((item) => item.part === chosen);
  const positions = part?.positions ?? [];
  const done = readDone();
  const position = asked ?? positions.find(({ key }) => !done.has(key)) ?? positions[0];
  const place = positions.findIndex(({ key }) => key === position?.key);
  const others = [...positions.slice(place + 1), ...positions.slice(0, Math.max(0, place))];
  const undone = others.find(({ key }) => !done.has(key));
  const addressFor = ({ key }, isPlaying) =>
    `/chess?${new URLSearchParams({
      ...(query.has("rating") && { rating: query.get("rating") }),
      part: chosen,
      position: key,
      ...(isPlaying && { play: "1" }),
    })}`;
  const isPlaying = query.has("play");
  const isFromGame = query.has("played");
  const wins = Number(query.get("wins") ?? 0);
  const level = position && levelIn(position.game, ratingsNow(games));
  const opponent = opponentRating(level, wins);
  const harder = opponentRating(level, wins + 1);
  const start = () => navigate(addressFor(position, true));

  const summary = found && (
    <>
      <div className="level__heading">
        <h1>{t("level")}</h1>
        <KindMenu kinds={kinds} kind={kind} />
      </div>
      <LevelPicker
        found={found}
        chosen={chosen}
        onChoose={(name) => replaceQuery({ part: name, position: null, play: null })}
      />
      <Weakness part={part} found={found} kind={kind} />
    </>
  );
  if (!position) {
    return (
      <div className="level">
        {summary}
        <p>{t("noPositions")}</p>
      </div>
    );
  }
  return (
    <PlayOut
      key={position.key}
      position={position}
      played={query.get("played")}
      isPlaying={isPlaying}
      rating={opponent}
      harder={harder > opponent ? harder : null}
      onHarder={() => replaceQuery({ wins: String(wins + 1) })}
      before={
        <>
          {summary}
          <PositionCard
            position={position}
            rating={opponent}
            place={place}
            total={positions.length}
            isDone={done.has(position.key)}
            onStart={start}
            onNext={() => redirect(addressFor(others[0], false))}
          />
          <MistakeList games={games} storyOf={storyOf} />
        </>
      }
      back={t(isFromGame ? "backToGame" : "level")}
      onStart={start}
      onBack={() => (isFromGame ? navigate(addressOf(position.game)) : redirect(addressFor(position, false)))}
      onNext={undone ? () => redirect(addressFor(undone, true)) : null}
      countDone={positions.length > 1 && !undone ? positions.length : 0}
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
        onChange={(event) => replaceQuery({ rating: event.target.value, position: null })}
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
  const { part: name, mistakeEvery, usualEvery } = part;
  const { rating } = kind;
  const isWeakest = isClear && name === lowest;
  const isStrongest = isClear && name === highest;
  const title = !isClear ? "noWeakest" : isWeakest ? `weakest_${name}` : isStrongest ? `strongest_${name}` : null;
  const facts = [
    isWeakest && mistakeEvery < usualEvery && tCount("mistakeEvery", mistakeEvery, { rating, usual: usualEvery }),
    describeFact(text, part),
  ].filter(Boolean);
  const isMixed = kind.key === "all";
  return (
    <section className="level__part">
      {title && <h2>{t(title)}</h2>}
      {facts.length > 0 && <p>{facts.join(" ")}</p>}
      <p className="small">
        {tCount("partsFrom", count)}{" "}
        {isMixed &&
          t("comparedWith", { site: siteName(kind.site), speed: t(`speed_${kind.speed}`).toLowerCase(), rating })}
      </p>
    </section>
  );
}

function describeFact({ t, tCount }, { part, white, black, ahead, won }) {
  if (part === "opening") return t("openingFact", { white, black });
  return part === "endgame" && ahead > 0 ? tCount("endgameFact", ahead, { won }) : null;
}

function PositionCard({ position, rating, place, total, isDone, onStart, onNext }) {
  const { t } = useText();
  const { game, ply, before, after, times } = position;
  const goal = goalOf(position);
  const { moves, chance } = GOALS[goal];
  return (
    <Card
      heading={t(`goal_${goal}`)}
      verdict={isDone ? "good" : null}
      note={place >= 0 && total > 1 ? t("placeOf", { number: place + 1, total }) : ""}
      sentences={[
        t(`playFrom_${game.result}`, {
          number: moveNumber(ply),
          opponent: game.players.opponent.name ?? t("opponentFallback"),
          before: Math.round(before),
          after: Math.round(after),
        }),
        times > 1 && t("timesHad", { count: times }),
      ].filter(Boolean)}
      aim={
        ["win", "hold"].includes(goal) ? t(`goalIs_${goal}`, { moves, rating }) : t("goalIs", { moves, chance, rating })
      }
      buttons={[
        { action: "start", label: t("playIt"), isMain: true },
        total > 1 && { action: "next", label: t("anotherOne") },
      ].filter(Boolean)}
      actions={{ start: onStart, next: onNext }}
      onPress={() => {}}
    />
  );
}
