import { useState } from "react";
import { Link } from "@/components/Link.jsx";
import { useBoardColours } from "@/hooks/useBoards.js";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";
import "./PlayerPills.css";

const SITES = ["chesscom", "lichess"];
const CHANGE = "/?change=1";

export function PlayerPills({ usernames, asking }) {
  const { t } = useText();
  return (
    <div className="players">
      {SITES.map((site) =>
        usernames[site] ? (
          <span key={site} className="player-pill">
            <Squares site={site} isAsking={asking.has(site)} />
            {siteName(site)} <b>{usernames[site]}</b>
          </span>
        ) : (
          <Link key={site} className="player-pill player-pill--missing" href={CHANGE}>
            {t("addPlayer", { site: siteName(site) })}
          </Link>
        ),
      )}
      <Link href={CHANGE}>{t("changePlayers")}</Link>
    </div>
  );
}

function Squares({ site, isAsking }) {
  const [light, dark] = useBoardColours(site);
  const [isTurning, setIsTurning] = useState(isAsking);
  if (isAsking && !isTurning) setIsTurning(true);
  return (
    <svg
      className={[
        "player-pill__squares",
        isAsking && "player-pill__squares--asking",
        isTurning && "player-pill__squares--turning",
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
