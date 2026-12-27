import { fetchFromUpstream, isTimeout, timeouts, UpstreamError } from "../upstream.js";
import { PLATFORM, playerColour, playerUrl } from "./utils.js";

export const MAX_ARCHIVES = 12;

export async function fetchGames(numberOfGames, username, gameType, colour) {
  const { archives = [] } = await (await fetchFromUpstream(PLATFORM, `${playerUrl(username)}/games/archives`)).json();
  const signal = AbortSignal.timeout(timeouts.chesscomGamesMs);

  const isOfColour = (game) => playerColour(game, username) === colour;
  const gamesInBothColours = [];
  let gamesBeforeGap = Infinity;
  let hasLoadedArchive = false;
  let lastError = null;

  for (const archive of archives.slice(-MAX_ARCHIVES).reverse()) {
    let archiveGames;
    try {
      archiveGames = await fetchArchive(archive, signal);
      hasLoadedArchive = true;
    } catch (err) {
      console.log(`Continuing without ${archive}: ${err.message}`);
      gamesBeforeGap = Math.min(gamesBeforeGap, gamesInBothColours.length);
      lastError = err;
      if (shouldStopFetching(err)) {
        break;
      }
      continue;
    }

    gamesInBothColours.push(...archiveGames.filter((game) => game.rules === "chess" && game.time_class === gameType));
    if (gamesInBothColours.filter(isOfColour).length >= numberOfGames) {
      break;
    }
  }

  if (lastError && !hasLoadedArchive) {
    throw isNotFound(lastError)
      ? new Error("None of the player's games could be fetched", { cause: lastError })
      : lastError;
  }

  gamesInBothColours.sort((a, b) => b.end_time - a.end_time);
  return {
    games: gamesInBothColours.filter(isOfColour).slice(0, numberOfGames),
    gamesInBothColours,
    gamesBeforeGap,
  };
}

async function fetchArchive(url, signal) {
  const { games = [] } = await (await fetchFromUpstream(PLATFORM, url, { signal })).json();
  return games;
}

function shouldStopFetching(err) {
  return isTimeout(err) || (err instanceof UpstreamError && err.status === 429);
}

function isNotFound(err) {
  return err instanceof UpstreamError && [404, 410].includes(err.status);
}
