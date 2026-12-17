import { fetchFromUpstream, isTimeout, timeouts, UpstreamError } from "../upstream.js";
import { PLATFORM, playerUrl } from "./utils.js";

export const MAX_ARCHIVES = 12;

export async function fetchGames(numberOfGames, username, gameType, colour, signal) {
  const { archives = [] } = await (
    await fetchFromUpstream(PLATFORM, `${playerUrl(username)}/games/archives`, { signal })
  ).json();
  const archivesSignal = AbortSignal.any([AbortSignal.timeout(timeouts.chesscomGamesMs), signal].filter(Boolean));

  const games = [];
  let gamesBeforeGap = Infinity;
  let hasLoadedArchive = false;
  let lastError = null;

  for (const archive of archives.slice(-MAX_ARCHIVES).reverse()) {
    let archiveGames;
    try {
      archiveGames = await fetchArchive(archive, archivesSignal);
      hasLoadedArchive = true;
    } catch (err) {
      console.log(`Continuing without ${archive}: ${err.message}`);
      gamesBeforeGap = Math.min(gamesBeforeGap, games.length);
      lastError = err;
      if (shouldStopFetching(err)) {
        break;
      }
      continue;
    }

    const matchingGames = archiveGames.filter(
      (game) => game.rules === "chess" && game.time_class === gameType && playerColour(game, username) === colour,
    );
    games.push(...matchingGames.slice(-(numberOfGames - games.length)));
    if (games.length === numberOfGames) {
      break;
    }
  }

  if (lastError && !hasLoadedArchive) {
    throw isNotFound(lastError)
      ? new Error("None of the player's games could be fetched", { cause: lastError })
      : lastError;
  }

  return { games: games.sort((a, b) => b.end_time - a.end_time), gamesBeforeGap };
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

function playerColour(game, username) {
  return game.white.username.toLowerCase() === username.toLowerCase() ? "white" : "black";
}
