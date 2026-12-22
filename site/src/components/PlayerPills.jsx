import { Link } from "@/components/Link.jsx";
import { useBoardColours } from "@/hooks/useBoards.js";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";
import "./PlayerPills.css";

const SITES = ["chesscom", "lichess"];
const CHANGE = "/?change=1";

export function PlayerPills({ usernames }) {
  const { t } = useText();
  return (
    <div className="players">
      {SITES.map((site) =>
        usernames[site] ? (
          <span key={site} className="player-pill">
            <Squares site={site} />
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

function Squares({ site }) {
  const [light, dark] = useBoardColours(site);
  return (
    <svg className="player-pill__squares" viewBox="0 0 2 2" aria-hidden="true">
      <path fill={light} d="M0 0h2v2H0z" />
      <path fill={dark} d="M1 0h1v1H1zM0 1h1v1H0z" />
    </svg>
  );
}
