import { createGame } from "@insights/game.js";
import { fromLichess } from "@insights/parsers/lichess.js";

const READERS = {
  lichess: ({ export: json, side }) => fromLichess(json, { side }),
  chesscom: createGame,
};

export const readGame = (finished) => READERS[finished.site](finished);
