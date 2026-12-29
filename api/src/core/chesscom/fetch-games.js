import { ENOUGH_GAMES, FEWEST_GAMES } from "../analytics.js";
import { fetchFromUpstream, shouldStopAsking, timeouts, UpstreamError } from "../upstream.js";
import { PLATFORM, playerColour, playerUrl } from "./utils.js";

export const MAX_ARCHIVES = 12;
export const ARCHIVES_BEFORE_SETTLING = 3;

const SHORTEST_GAME_MS = 10_000;

export async function fetchGames(numberOfGames, username, gameType, colour, numberOfRatedGames = Infinity) {
  const { archives = [] } = await (await fetchFromUpstream(PLATFORM, `${playerUrl(username)}/games/archives`)).json();
  const signal = AbortSignal.timeout(timeouts.chesscomGamesMs);

  const isWanted = (game) =>
    game.rules === "chess" && game.time_class === gameType && !isAborted(game) && playerColour(game, username);
  const isOfColour = (game) => playerColour(game, username) === colour;
  const gamesInBothColours = [];
  let gamesBeforeGap = Infinity;
  let hasLoadedArchive = false;
  let lastError = null;

  const hasEnough = (archivesRead) => {
    const gamesNeeded = archivesRead < ARCHIVES_BEFORE_SETTLING ? numberOfGames : Math.min(numberOfGames, ENOUGH_GAMES);
    const gamesFound = gamesInBothColours.filter(isOfColour).length;
    const hasEveryRatedGame = gamesInBothColours.filter(({ rated }) => rated).length >= numberOfRatedGames;
    return gamesFound >= gamesNeeded || (hasEveryRatedGame && gamesFound >= FEWEST_GAMES);
  };

  for (const [i, archive] of archives.slice(-MAX_ARCHIVES).reverse().entries()) {
    let archived;
    try {
      archived = await fetchArchive(archive, signal);
    } catch (err) {
      console.log(`Continuing without ${archive}: ${err.message}`);
      gamesBeforeGap = Math.min(gamesBeforeGap, gamesInBothColours.length);
      lastError = err;
      if (shouldStopAsking(err)) {
        break;
      }
      continue;
    }

    if (!hasLoadedArchive && !(archived.ageMs <= SHORTEST_GAME_MS)) {
      console.log(`No streak: ${archive} is ${archived.ageMs / 1000} s old`);
      gamesBeforeGap = 0;
    }
    hasLoadedArchive = true;
    gamesInBothColours.push(...archived.games.filter(isWanted));
    if (hasEnough(i + 1)) {
      if (archive !== archives[0]) {
        gamesBeforeGap = Math.min(gamesBeforeGap, gamesInBothColours.length);
      }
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
    firstMonth: archives[0]?.split("/").slice(-2).join("-"),
  };
}

const isAborted = ({ white }) => white.result === "aborted";

async function fetchArchive(url, signal) {
  const response = await fetchFromUpstream(PLATFORM, url, { signal });
  const { games = [] } = await response.json();
  return { games, ageMs: Date.parse(response.headers.get("date")) - Date.parse(response.headers.get("last-modified")) };
}

function isNotFound(err) {
  return err instanceof UpstreamError && [404, 410].includes(err.status);
}
