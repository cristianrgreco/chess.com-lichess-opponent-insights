import { encodeGame } from "@insights/handoff.js";
import { findFact, isAboutOneMove } from "@insights/hook.js";

const SITE_URL = import.meta.env.MODE === "production" ? "https://chessgameinsights.com" : "http://localhost:5180";

const linkTo = (game) => `${SITE_URL}/${game.site}/${game.id}#${encodeGame(game)}`;

const linkToMove = (game, move) => `${linkTo(game)}&from=card&move=${move}`;

export function createHookCard(game, hook) {
  return {
    hook,
    position: game.positions[Math.min(hook.ply, game.positions.length - 1)],
    arrow: hook.arrow ?? null,
    side: game.side,
    address: `${linkTo(game)}&from=card`,
  };
}

export function createFactCard(game) {
  const fact = findFact(game);
  if (!fact) return null;
  return { ...createHookCard(game, fact), address: isAboutOneMove(fact) ? linkToMove(game, fact.ply) : linkTo(game) };
}

export function createStoryCard(game, { words, ply, move, arrow }) {
  const address = move === null ? linkTo(game) : linkToMove(game, move);
  return { words, position: game.positions[ply], arrow, side: game.side, address };
}
