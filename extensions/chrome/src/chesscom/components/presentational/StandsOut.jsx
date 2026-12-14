import Insight from "@/shared/components/presentational/Insight.jsx";

export default function StandsOut({ insights }) {
  const found = insights && [insights.form, insights.openings, insights.endings, insights.clock].filter(Boolean);
  return (
    <section>
      <h2>What stands out</h2>
      {found?.map((insight) => (
        <Insight key={insight.text} insight={insight} />
      ))}
      {found?.length === 0 && <p>Too few games to spot a pattern.</p>}
    </section>
  );
}
