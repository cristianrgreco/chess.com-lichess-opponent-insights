import { winningChance } from "@insights/chances.js";

export const CANDIDATES = 12;
export const OPPONENT_NODES = 20_000;
export const CHANCE_NODES = 20_000;
const WILD = 20;
const LEAST = 0.02;
const WEAKEST = 400;
const STRONGEST = 2300;
const STRONGER_ON_CHESSCOM = 200;
const LEVELS = [1000, 2000];
const HABITS = {
  opening: { calm: [1.08, 1.59], wild: [0.67, 0.3] },
  middlegame: { calm: [0.87, 1.74], wild: [0.7, 0.5] },
  endgame: { calm: [0.75, 1.4], wild: [0.73, 0.49] },
};

const headStart = (site) => (site === "chesscom" ? STRONGER_ON_CHESSCOM : 0);

export const withinReach = (site, rating) =>
  Math.max(WEAKEST - headStart(site), Math.min(STRONGEST - headStart(site), rating));

function between([low, high], strength) {
  const place = (strength - LEVELS[0]) / (LEVELS[1] - LEVELS[0]);
  return Math.max(LEAST, low + (high - low) * place);
}

function sharesOf(losses, softness) {
  const weights = losses.map((loss) => Math.exp(-loss / softness));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => weight / total);
}

export function chooseMove(candidates, { part, site, rating, luck }) {
  const chances = candidates.map(winningChance);
  const losses = chances.map((chance) => Math.max(...chances) - chance);
  const strength = withinReach(site, rating) + headStart(site);
  const wild = between(HABITS[part].wild, strength);
  const [calmShares, wildShares] = [between(HABITS[part].calm, strength), WILD].map((soft) => sharesOf(losses, soft));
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
