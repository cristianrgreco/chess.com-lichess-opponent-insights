import { inferTimeControl, remainingClocks } from "@insights/clocks.js";
import { createGame } from "@insights/game.js";
import { encodeGame } from "@insights/handoff.js";
import { findHook } from "@insights/hook.js";
import { fromLichess } from "@insights/parsers/lichess.js";

const SITE_URL = "http://localhost:5180";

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

export function createCard({ site, ...finished }) {
  const game = READERS[site]({ site, ...finished });
  const hook = game && findHook(game);
  if (!hook) return null;
  return {
    hook,
    position: game.positions[Math.min(hook.ply, game.positions.length - 1)],
    side: game.side,
    address: `${SITE_URL}/${site}/${game.id}#${encodeGame(game)}&from=card`,
  };
}

export function answerCardRequests() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action !== "FIND_POSTGAME_CARD") return;
    try {
      sendResponse(createCard(message.payload));
    } catch (err) {
      console.error("Couldn't read the finished game", err);
      sendResponse(null);
    }
  });
}
