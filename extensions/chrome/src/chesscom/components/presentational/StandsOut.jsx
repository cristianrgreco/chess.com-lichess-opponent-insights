import Insight from "@/shared/components/presentational/Insight.jsx";
import { t } from "@/shared/i18n.js";

export default function StandsOut({ insights }) {
  const found = [insights.form, insights.openings, insights.endings, insights.clock].filter(Boolean);
  return (
    <section>
      <h2>{t("standsOut")}</h2>
      <div className="ca_stands_out">
        {found.map((insight) => (
          <Insight key={insight.text} insight={insight} />
        ))}
        {found.length === 0 && <p>{t("tooFewGames")}</p>}
      </div>
    </section>
  );
}
