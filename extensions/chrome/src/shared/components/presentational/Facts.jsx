export default function Facts({ summary }) {
  const facts = [
    { label: "Rating", value: summary?.rating },
    { label: "Peak", value: summary?.peak },
    { label: "Puzzles", value: summary?.puzzles },
    { label: "Disconnects", value: formatDisconnects(summary) },
  ];
  return (
    <dl className="ca_facts">
      {facts.map(({ label, value }) => (
        <div key={label} className="ca_facts__fact">
          <dt>{label}</dt>
          <dd className={summary ? "" : "ca_facts__blank"}>{summary && (value ?? "–")}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatDisconnects(summary) {
  return summary && summary.disconnects !== null ? `${(summary.disconnects * 100).toFixed(1)}%` : null;
}
