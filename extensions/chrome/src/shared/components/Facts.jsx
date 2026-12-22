import { precisePercent } from "@/shared/format.js";
import { t } from "@/shared/i18n.js";

export default function Facts({ summary, waiting = false }) {
  const facts = [
    { label: t("rating"), value: summary?.rating },
    { label: t("peak"), value: summary?.peak },
    { label: t("puzzles"), value: summary?.puzzles },
    { label: t("disconnects"), value: formatDisconnects(summary) },
  ];
  return (
    <dl className="ca_facts">
      {facts.map(({ label, value }) => (
        <div key={label} className="ca_facts__fact">
          <dt>{label}</dt>
          <dd className={summary ? "" : `ca_facts__blank ${waiting ? "ca_sweep" : ""}`}>{summary && (value ?? "–")}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatDisconnects(summary) {
  return summary && summary.disconnects !== null ? precisePercent(summary.disconnects) : null;
}
