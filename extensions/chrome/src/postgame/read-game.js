import { inferTimeControl, remainingClocks } from "@insights/clocks.js";
import { createGame } from "@insights/game.js";
import { fromLichess } from "@insights/parsers/lichess.js";

const READERS = {
  lichess: ({ export: json, side }) => fromLichess(json, { side }),
  chesscom: ({ spent, finalClocks, ...game }) => {
    const hasTimes = spent.length === game.moves.length && finalClocks.every(Number.isFinite);
    const timeControl = hasTimes ? inferTimeControl(spent, finalClocks) : null;
    return createGame({
      ...game,
      timeControl,
      clocks: timeControl ? remainingClocks(spent, timeControl) : [],
      finalClock: finalClocks[game.moves.length % 2],
    });
  },
};

export const readGame = ({ site, ...finished }) => READERS[site]({ site, ...finished });
