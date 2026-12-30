import { useState } from "react";
import { Link } from "@/components/Link.jsx";
import { useBoardColours } from "@/hooks/useBoards.js";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";
import "./Usernames.css";

const SITES = ["chesscom", "lichess"];
const CHANGE = "/?change=1";

export function Usernames({ usernames, asking, ratings }) {
  const { t } = useText();
  return (
    <div className="usernames">
      {SITES.map((site) =>
        usernames[site] ? (
          <span key={site} className="username">
            <Squares site={site} isAsking={asking.has(site)} />
            {siteName(site)} <b>{usernames[site]}</b>
            {ratings.has(site) && <Rating rating={ratings.get(site)} />}
          </span>
        ) : (
          <Link key={site} className="username username--missing" href={CHANGE}>
            {t("addPlayer", { site: siteName(site) })}
          </Link>
        ),
      )}
      <Link href={CHANGE}>{t("changePlayers")}</Link>
    </div>
  );
}

function Rating({ rating: { site, speed, games } }) {
  const { t } = useText();
  return (
    <Link className="username__rating" href={`/rating?rating=${site}-${speed}`}>
      {t("ratingNow", { speed: t(`speed_${speed}`), rating: games.at(-1).after })}
    </Link>
  );
}

function Squares({ site, isAsking }) {
  const [light, dark] = useBoardColours(site);
  const [isTurning, setIsTurning] = useState(isAsking);
  if (isAsking && !isTurning) setIsTurning(true);
  return (
    <svg
      className={[
        "username__squares",
        isAsking && "username__squares--asking",
        isTurning && "username__squares--turning",
      ]
        .filter(Boolean)
        .join(" ")}
      viewBox="0 0 2 2"
      aria-hidden="true"
      onAnimationIteration={() => setIsTurning(isAsking)}
    >
      <path fill={light} d="M0 0h2v2H0z" />
      <path fill={dark} d="M1 0h1v1H1zM0 1h1v1H0z" />
    </svg>
  );
}
