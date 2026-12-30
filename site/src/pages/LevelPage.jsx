import { Card } from "@/components/Card.jsx";
import { LevelPicker } from "@/components/LevelPicker.jsx";
import { Message } from "@/components/Message.jsx";
import { PlayOut } from "@/components/PlayOut.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { addressOf, navigate, replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { goalOf } from "@/hooks/usePlayOut.js";
import { useText } from "@/hooks/useText.js";
import { countRead, FEWEST_GAMES, findParts, findPosition, PARTS, ratingsNow } from "@/library/parts.js";
import { siteName } from "@/text/describe.js";
import { moveNumber } from "@insights/board.js";
import "./LevelPage.css";

export function LevelPage() {
  const { t, tCount } = useText();
  usePageTitle(t("level"));
  const { games, storyOf } = useLibrary();
  const { query } = useLocation();
  const ratings = ratingsNow(games);
  const rated = ratings.find(({ key }) => key === query.get("rating")) ?? ratings[0];
  const found = rated ? findParts(games, storyOf, rated.rating) : null;
  const asked = findPosition(games, storyOf, query.get("position"));
  if (!found && !asked) {
    return (
      <Message title={t("level")}>{tCount("notEnough", countRead(games, storyOf), { needed: FEWEST_GAMES })}</Message>
    );
  }
  const chosen = PARTS.includes(query.get("part")) ? query.get("part") : (found?.lowest ?? asked.part);
  const part = found?.parts.find((item) => item.part === chosen);
  const positions = part?.positions ?? [];
  const position = asked ?? positions[0];
  const place = positions.findIndex(({ key }) => key === position?.key);
  const next = positions[(place + 1) % positions.length];
  const show = (other, isPlaying) =>
    replaceQuery({ part: chosen, position: other.key, play: isPlaying ? "1" : null, played: null });
  const isPlaying = query.has("play");
  const start = () => {
    show(position, true);
    window.scrollTo(0, 0);
  };
  const isFromGame = query.has("played");

  const summary = found && (
    <>
      <div className="level__heading">
        <h1>{t("level")}</h1>
        <RatingMenu ratings={ratings} rated={rated} />
      </div>
      <LevelPicker
        found={found}
        chosen={chosen}
        onChoose={(name) => replaceQuery({ part: name, position: null, play: null })}
      />
      <Weakness part={part} found={found} rating={rated.rating} />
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
      before={
        <>
          {summary}
          <PositionCard
            position={position}
            place={place}
            total={positions.length}
            onStart={start}
            onNext={() => show(next, false)}
          />
          <p className="small">{tCount("partsFrom", found?.count ?? 0)}</p>
        </>
      }
      back={t(isFromGame ? "backToGame" : "level")}
      onStart={start}
      onBack={() => (isFromGame ? navigate(addressOf(position.game)) : show(position, false))}
      onNext={positions.length > 1 ? () => show(next, true) : null}
    />
  );
}

function RatingMenu({ ratings, rated }) {
  const { t } = useText();
  const hasBothSites = new Set(ratings.map(({ site }) => site)).size > 1;
  const nameOf = ({ site, speed, rating }) =>
    `${hasBothSites ? `${siteName(site)}, ${t(`speed_${speed}`).toLowerCase()}` : t(`speed_${speed}`)} ${rating}`;
  if (ratings.length === 1) return <p>{nameOf(rated)}</p>;
  return (
    <span className="choices__select">
      <select
        className="choices__menu"
        aria-label={t("gameTypes")}
        value={rated.key}
        onChange={(event) => replaceQuery({ rating: event.target.value })}
      >
        {ratings.map((item) => (
          <option key={item.key} value={item.key}>
            {nameOf(item)}
          </option>
        ))}
      </select>
    </span>
  );
}

function Weakness({ part, found: { isClear, lowest, highest }, rating }) {
  const text = useText();
  const { t, tCount } = text;
  const { part: name, mistakeEvery, usualEvery } = part;
  const title = !isClear ? "noWeakest" : name === lowest ? `weakest_${name}` : `part_${name}`;
  return (
    <section className="level__part">
      <h2>{t(isClear && name === highest ? `strongest_${name}` : title)}</h2>
      <p>
        {tCount("mistakeEvery", mistakeEvery, { rating, usual: usualEvery })} {describeFact(text, part)}
      </p>
    </section>
  );
}

function describeFact({ t, tCount }, { part, white, black, ahead, won, most, turned }) {
  if (part === "opening") return t("openingFact", { white, black });
  if (part === "endgame") return ahead > 0 ? tCount("endgameFact", ahead, { won }) : null;
  return most && tCount("middlegameFact", most.count, { pattern: t(`pattern_${most.pattern}`).toLowerCase(), turned });
}

function PositionCard({ position, place, total, onStart, onNext }) {
  const { t } = useText();
  const { game, ply, before, after } = position;
  return (
    <Card
      heading={t(`goal_${goalOf(position)}`)}
      note={place >= 0 ? t("placeOf", { number: place + 1, total }) : ""}
      sentences={[
        t(`playFrom_${game.result}`, {
          number: moveNumber(ply),
          opponent: game.players.opponent.name ?? t("opponentFallback"),
          before: Math.round(before),
          after: Math.round(after),
        }),
      ]}
      buttons={[
        { action: "start", label: t("playIt"), isMain: true },
        total > 1 && { action: "next", label: t("anotherOne") },
      ].filter(Boolean)}
      actions={{ start: onStart, next: onNext }}
      onPress={() => {}}
    />
  );
}
