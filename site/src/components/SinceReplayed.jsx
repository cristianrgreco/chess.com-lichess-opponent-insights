import { Arrow } from "@/components/Arrow.jsx";
import { Link } from "@/components/Link.jsx";
import { addressOf } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import { localeOf } from "@/text/index.js";
import { countUse } from "@/usage/usage.js";

export function SinceReplayed({ since: { game, pattern }, ref }) {
  const { t, code } = useText();
  const dayIn = (month) => new Date(game.playedAt).toLocaleDateString(localeOf(code), { day: "numeric", month });
  return (
    <section className="since-replayed" ref={ref}>
      <h3>{t("againTitle")}</h3>
      <p>{t(`before_${pattern}`, { date: dayIn("long") })}</p>
      <Link className="button button--small" href={addressOf(game)} onClick={() => countUse("openRepeated")}>
        <span>{t("seeGameOf", { date: dayIn("short") })}</span>
        <Arrow />
      </Link>
    </section>
  );
}
