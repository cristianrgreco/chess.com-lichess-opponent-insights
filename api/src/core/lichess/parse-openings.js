import { sortByNumberOfGamesDesc } from "../analytics.js";
import { gameResult } from "./utils.js";

/**
 * Results per opening (e.g. "Sicilian Defense") and per variation within it (e.g. "Najdorf Variation"),
 * most played first.
 */
export function parseOpenings(games, colour) {
  const openings = new Map();

  for (const game of games.filter((aGame) => aGame.opening)) {
    const { name, variationName } = parseOpeningName(game.opening.name);

    const opening = getOrCreate(openings, name, () => ({ name, games: [], variations: new Map() }));
    opening.games.push(game);

    if (variationName) {
      getOrCreate(opening.variations, variationName, () => ({ name: variationName, games: [] })).games.push(game);
    }
  }

  return Array.from(openings.values())
    .map((opening) => ({
      name: opening.name,
      insights: calculateInsights(opening.games, colour),
      variations: Array.from(opening.variations.values())
        .map((variation) => ({ name: variation.name, insights: calculateInsights(variation.games, colour) }))
        .sort(sortByNumberOfGamesDesc),
    }))
    .sort(sortByNumberOfGamesDesc);
}

/** "Sicilian Defense: Najdorf Variation, English Attack" is the Najdorf variation of the Sicilian. */
export function parseOpeningName(openingName) {
  const separatorIndex = openingName.indexOf(": ");
  if (separatorIndex === -1) {
    return { name: openingName };
  }
  return {
    name: openingName.slice(0, separatorIndex),
    variationName: openingName.slice(separatorIndex + 2),
  };
}

function calculateInsights(games, colour) {
  const results = { win: {}, lose: {}, draw: {} };
  const totals = { win: 0, lose: 0, draw: 0 };
  const accuracies = [];

  for (const game of games) {
    const result = gameResult(game, colour);
    totals[result]++;
    results[result][game.status] = (results[result][game.status] ?? 0) + 1;

    const accuracy = game.players[colour]?.analysis?.accuracy;
    if (accuracy !== undefined) {
      accuracies.push(accuracy);
    }
  }

  return {
    numberOfGames: games.length,
    results,
    totals,
    accuracy: accuracies.length === 0 ? undefined : accuracies.reduce((a, b) => a + b, 0) / accuracies.length,
  };
}

function getOrCreate(map, key, create) {
  if (!map.has(key)) {
    map.set(key, create());
  }
  return map.get(key);
}
