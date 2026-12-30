import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { Parts } from "@/components/Parts.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";
import { replaceQuery, useLocation } from "@/hooks/useLocation.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import { findParts, PARTS, ratingsNow } from "@/library/parts.js";
import { siteName } from "@/text/describe.js";
import "./PartsPage.css";

export function PartsPage() {
  const { t, tCount } = useText();
  usePageTitle(t("parts"));
  const { games, storyOf, players } = useLibrary();
  const { query } = useLocation();
  const ratings = ratingsNow(games);
  const rated = ratings.find(({ key }) => key === query.get("rating")) ?? ratings[0];
  const found = rated ? findParts(games, storyOf, rated.rating) : null;
  if (!found) return <h1>{t("parts")}</h1>;

  const chosen = PARTS.includes(query.get("part")) ? query.get("part") : (found.weakest ?? "opening");
  const part = found.parts.find((item) => item.part === chosen);
  const nameOf = ({ site, speed }) =>
    players.length > 1 ? `${siteName(site)}, ${t(`speed_${speed}`).toLowerCase()}` : t(`speed_${speed}`);

  return (
    <div className="parts-page">
      <div className="games__heading">
        <h1>{t("parts")}</h1>
        {ratings.length === 1 ? (
          <p>
            {nameOf(rated)} <b>{rated.rating}</b>
          </p>
        ) : (
          <div className="choices" role="group" aria-label={t("gameTypes")}>
            {ratings.map((item) => (
              <button
                key={item.key}
                type="button"
                className="choices__option"
                aria-pressed={item === rated}
                onClick={() => replaceQuery({ rating: item.key })}
              >
                {nameOf(item)} <b>{item.rating}</b>
              </button>
            ))}
          </div>
        )}
      </div>
      <Parts found={found} rating={rated.rating} chosen={chosen} onChoose={(name) => replaceQuery({ part: name })} />
      <p className="small">{tCount("partsFrom", found.count)}</p>
      <Part key={chosen} part={part} found={found} rating={rated.rating} />
    </div>
  );
}

function Part({ part, found, rating }) {
  const { t } = useText();
  const { positions } = part;
  const isWeakest = part.part === found.weakest;
  const title = isWeakest ? "weakest" : part.part === found.strongest ? "strongest" : "part";
  return (
    <section className="part-detail">
      <div className="part-detail__facts">
        <h2>{t(`${title}_${part.part}`)}</h2>
        <Mistakes part={part} rating={rating} />
        <Fact part={part} />
      </div>
      {positions.length > 0 && (
        <div className="part-detail__positions">
          <div className="patterns__heading">
            <h2>{t(`positions_${part.part}`)}</h2>
            <Link className="button button--main" href={playAddress(positions[0])}>
              {t("playOut")}
            </Link>
          </div>
          <ul>
            {positions.map((position) => (
              <li key={position.key}>
                <PositionLink position={position} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const playAddress = ({ key }) => `/play?${new URLSearchParams({ position: key })}`;

function PositionLink({ position }) {
  const text = useText();
  const { game, ply, before, after } = position;
  return (
    <Link className="position" href={playAddress(position)}>
      <Board fen={game.positions[ply]} isFlipped={game.side === "black"} label="" site={game.site} />
      <span>
        <span className="visually-hidden">{text.t("positionChances")} </span>
        <b className="bad">{text.t("positionSwing", { before: Math.round(before), after: Math.round(after) })}</b>
      </span>
      <small>
        {game.players.opponent.name} {game.players.opponent.rating}
      </small>
    </Link>
  );
}

function Mistakes({ part: { mistakeEvery, usualEvery }, rating }) {
  const { t, tCount } = useText();
  const most = Math.max(mistakeEvery, usualEvery);
  const rows = [
    { name: t("you"), every: mistakeEvery, isYou: true },
    { name: t("othersAt", { rating }), every: usualEvery },
  ];
  return (
    <div className="every">
      <p>{t("mistakeEvery")}</p>
      <dl>
        {rows.map(({ name, every, isYou }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className="every__bar" aria-hidden="true">
              <span
                className={isYou ? (every < usualEvery ? "every__you every__you--worse" : "every__you") : ""}
                style={{ width: `${(every / most) * 100}%` }}
              />
            </dd>
            <dd>
              <b>{tCount("everyMoves", every)}</b>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Fact({ part }) {
  const { t, tCount } = useText();
  if (part.part === "opening") return <p>{t("openingFact", { white: part.white, black: part.black })}</p>;
  if (part.part === "endgame")
    return part.ahead > 0 ? <p>{tCount("endgameFact", part.ahead, { won: part.won })}</p> : null;
  if (!part.most) return null;
  return (
    <p>
      {tCount("middlegameFact", part.most.count, {
        pattern: t(`pattern_${part.most.pattern}`).toLowerCase(),
        turned: part.turned,
      })}
    </p>
  );
}
