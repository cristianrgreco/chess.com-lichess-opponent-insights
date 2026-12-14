export default function GamesAnalysed({ userAnalytics }) {
  return (
    <span className={`ca_games_analysed ca_placeholder ${userAnalytics ? "" : "ca_placeholder_enabled"}`}>
      {calculateText(userAnalytics)}
    </span>
  );
}

function calculateText(userAnalytics) {
  if (!userAnalytics) {
    return "Based on ?? games";
  }
  const { numberOfGames } = userAnalytics.games.stats;
  return `Based on ${numberOfGames} ${numberOfGames === 1 ? "game" : "games"}`;
}
