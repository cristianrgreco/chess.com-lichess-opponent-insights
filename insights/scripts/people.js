import { readFileSync } from "node:fs";
import path from "node:path";
import { levelToAsk } from "../src/at-your-level.js";
import { guessMoves } from "../src/people/guess-moves.js";
import { readNetwork } from "../src/people/weights.js";

const NETWORKS = path.resolve(import.meta.dirname, "../../site/public/people");
const networks = new Map();

export function networkFor(level) {
  if (!networks.has(level)) networks.set(level, readNetwork(readFileSync(path.join(NETWORKS, `maia-${level}.pb`))));
  return networks.get(level);
}

export function askPeople(game) {
  const level = levelToAsk(game);
  return level === null ? null : async (positions) => guessMoves(networkFor(level), positions);
}
