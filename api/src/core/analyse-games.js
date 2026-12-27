import { calculateMoveTimeDurations, calculateResultRates, summariseAccuracy } from "./analytics.js";

export function analyseGames(games, endingCodes) {
  return {
    stats: {
      numberOfGames: games.length,
      win: calculateResultRates(endingsOf(games, "win"), endingCodes),
      lose: calculateResultRates(endingsOf(games, "lose"), endingCodes),
    },
    results: games.map(({ result }) => result),
    openings: analyseOpenings(games),
    moveTimes: games.map(({ clocks, increment }) => calculateMoveTimeDurations(clocks, increment)),
  };
}

function endingsOf(games, result) {
  return games.filter((game) => game.result === result).map(({ ending }) => ending);
}

function analyseOpenings(games) {
  return groupMostPlayedFirst(games, ({ opening }) => opening.name).map(([name, gamesOfOpening]) => ({
    name,
    insights: calculateInsights(gamesOfOpening),
    variations: analyseVariations(gamesOfOpening),
  }));
}

function analyseVariations(games) {
  const gamesWithVariation = games.filter(({ opening }) => opening.variationName);
  return groupMostPlayedFirst(gamesWithVariation, ({ opening }) => opening.variationName).map(
    ([name, gamesOfVariation]) => ({ name, insights: calculateInsights(gamesOfVariation) }),
  );
}

function groupMostPlayedFirst(games, nameOf) {
  return Array.from(Map.groupBy(games, nameOf)).sort(([, a], [, b]) => b.length - a.length);
}

function calculateInsights(games) {
  const results = { win: {}, lose: {}, draw: {} };
  const totals = { win: 0, lose: 0, draw: 0 };
  for (const { result, ending } of games) {
    totals[result]++;
    results[result][ending] = (results[result][ending] ?? 0) + 1;
  }

  const accuracy = summariseAccuracy(games.map((game) => game.accuracy))?.average;
  return { numberOfGames: games.length, results, totals, accuracy };
}
