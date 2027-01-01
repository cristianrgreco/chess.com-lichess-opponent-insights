import { Arrow } from "@/components/Arrow.jsx";
import { Link } from "@/components/Link.jsx";
import { addressOf } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import { moveName, nameMove } from "@/text/describe.js";
import { localeOf } from "@/text/index.js";

function describe({ t }, game, { name, earlier, ply, threat }, date) {
  const before = t(`before_${earlier.pattern}`, { date });
  if (name === "again") return before;
  const move = moveName(game, ply);
  const seen = threat ? t("seenThreat", { move, threat: nameMove(ply + 1, threat) }) : t("seenChance", { move });
  return `${seen} ${before}`;
}

export function SinceReplayed({ game, since }) {
  const text = useText();
  const { t, code } = text;
  const { earlier } = since;
  const dayIn = (month) =>
    new Date(earlier.game.playedAt).toLocaleDateString(localeOf(code), { day: "numeric", month });
  return (
    <section className="since-replayed">
      <h3>{t(since.name === "again" ? "againTitle" : "seenTitle")}</h3>
      <p>{describe(text, game, since, dayIn("long"))}</p>
      <Link className="button button--small" href={addressOf(earlier.game)}>
        <span>{t("seeGameOf", { date: dayIn("short") })}</span>
        <Arrow />
      </Link>
    </section>
  );
}
