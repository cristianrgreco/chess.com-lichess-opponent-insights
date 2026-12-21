import { encodeGame } from "@insights/handoff.js";
import { findHook } from "@insights/hook.js";

const SITE_URL = import.meta.env.VITE_SITE_URL || "http://localhost:5180";

const linkTo = (game) => `${SITE_URL}/${game.site}/${game.id}#${encodeGame(game)}`;

export function createHookCard(game, hook = findHook(game)) {
  if (!hook) return null;
  return {
    hook,
    position: game.positions[Math.min(hook.ply, game.positions.length - 1)],
    arrow: hook.arrow ?? null,
    side: game.side,
    address: `${linkTo(game)}&from=card`,
  };
}

export function createStoryCard(game, { words, ply, move, arrow }) {
  const address = move === null ? linkTo(game) : `${linkTo(game)}&from=card&move=${move}`;
  return { words, position: game.positions[ply], arrow, side: game.side, address };
}
