import { encodeGame } from "@insights/handoff.js";
import { findFact, isAboutOneMove } from "@insights/hook.js";

const STOCKFISH = "stockfish";
const RULES = "rules";

const linkTo = (game, reader) =>
  `${import.meta.env.VITE_SITE_URL}/${game.site}/${game.id}#${encodeGame(game)}&card=${reader}`;
const linkToMove = (game, reader, move) => `${linkTo(game, reader)}&from=card&move=${move}`;

export const createLinkCard = ({ site, id, side }) => ({
  isLink: true,
  address: `${import.meta.env.VITE_SITE_URL}/${site}/${id}#side=${side}`,
});

export function createHookCard(game, hook) {
  return {
    hook,
    position: game.positions[Math.min(hook.ply, game.positions.length - 1)],
    arrow: hook.arrow ? { uci: hook.arrow, tone: hook.kind === "missedPiece" ? "good" : "bad" } : null,
    side: game.side,
    address: `${linkTo(game, STOCKFISH)}&from=card`,
  };
}

export function createFactCard(game) {
  const fact = findFact(game);
  if (!fact) return null;
  const address = isAboutOneMove(fact) ? linkToMove(game, RULES, fact.ply) : linkTo(game, RULES);
  return { ...createHookCard(game, fact), address };
}

export function createStoryCard(game, { words, ply, move, arrow }) {
  const address = move === null ? linkTo(game, STOCKFISH) : linkToMove(game, STOCKFISH, move);
  return { words, position: game.positions[ply], arrow, side: game.side, address };
}
