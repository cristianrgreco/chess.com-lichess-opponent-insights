export function ask({ summary, insights }) {
  const { openings } = insights;
  return {
    says: openings && openings.tone !== "note" ? openings.tone : null,
    detail: openings && `${openings.text}. ${openings.detail} (${summary.win} of ${summary.games} in all)`,
  };
}
