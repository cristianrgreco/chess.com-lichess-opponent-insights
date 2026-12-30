import { winningChance } from "@insights/chances.js";

export const CANDIDATES = 12;
export const OPPONENT_NODES = 20_000;
const WILD = 40;
const LEAST = 0.02;
export const WEAKEST = 800;
export const STRONGEST = 2200;
const LEVELS = [1000, 1500, 2000];
const HABITS = {
  opening: { calm: [1.39, 1.96, 2.26], wild: [0.54, 0.3, 0.06] },
  middlegame: { calm: [0.23, 1.08, 1.69], wild: [0.74, 0.6, 0.44] },
  endgame: { calm: [1.99, 1.21, 0.52], wild: [0.48, 0.45, 0.43] },
};

function between(values, rating) {
  const place = (Math.max(WEAKEST, Math.min(STRONGEST, rating)) - LEVELS[0]) / (LEVELS[1] - LEVELS[0]);
  const low = Math.max(0, Math.min(LEVELS.length - 2, Math.floor(place)));
  return Math.max(LEAST, values[low] + (values[low + 1] - values[low]) * (place - low));
}

function sharesOf(losses, softness) {
  const weights = losses.map((loss) => Math.exp(-loss / softness));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => weight / total);
}

export function chooseMove(candidates, { part, rating, luck }) {
  const chances = candidates.map(winningChance);
  const losses = chances.map((chance) => Math.max(...chances) - chance);
  const wild = between(HABITS[part].wild, rating);
  const [calmShares, wildShares] = [between(HABITS[part].calm, rating), WILD].map((soft) => sharesOf(losses, soft));
  let left = luck;
  const chosen = losses.findIndex((_, i) => (left -= (1 - wild) * calmShares[i] + wild * wildShares[i]) < 0);
  return candidates[chosen === -1 ? 0 : chosen];
}

const HASH_SIZE = 2 ** 32;

export function luckOf(...parts) {
  let hash = 2166136261;
  for (const letter of parts.join("/")) hash = Math.imul(hash ^ letter.charCodeAt(), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0;
  return ((hash ^ (hash >>> 13)) >>> 0) / HASH_SIZE;
}
