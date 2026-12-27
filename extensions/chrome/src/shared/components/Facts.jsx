import { percent, precisePercent } from "@/shared/format.js";
import { t, tCount } from "@/shared/i18n.js";

export default function Facts({ summary, waiting = false }) {
  const facts = [
    { label: t("rating"), value: summary?.rating },
    { label: t("peak"), value: summary?.peak },
    { label: t("puzzles"), value: summary?.puzzles },
    { label: t("accuracy"), ...describeAccuracy(summary) },
    { label: t("disconnects"), value: formatDisconnects(summary) },
  ];
  return (
    <dl className="ca_facts">
      {facts.map(({ label, value, title }) => (
        <div key={label} className="ca_facts__fact" title={title}>
          <dt>{label}</dt>
          <dd className={summary ? "" : `ca_facts__blank ${waiting ? "ca_shine" : ""}`}>{summary && (value ?? "–")}</dd>
        </div>
      ))}
    </dl>
  );
}

function describeAccuracy(summary) {
  if (!summary?.accuracy) return {};
  const { average, games } = summary.accuracy;
  return { value: percent(average / 100), title: tCount("averageOfAnalysedGames", games) };
}

function formatDisconnects(summary) {
  return summary && summary.disconnects !== null ? precisePercent(summary.disconnects) : null;
}
