import { encodeGame } from "../../../insights/src/handoff.js";
import { readGames, toGame } from "../../../insights/tests/support/games.js";

export const gameCalled = (id) => toGame(readGames().find((game) => game.id === id));

export function addressOf(game, { card = false, move = null, lang = "en" } = {}) {
  const fromCard = card ? `&from=card${move === null ? "" : `&move=${move}`}` : "";
  return `/${game.site}/${game.id}?lang=${lang}#${encodeGame(game)}${fromCard}`;
}
