import { ENOUGH_GAMES, FEWEST_GAMES } from "../analytics.js";
import { fetchFromUpstream, shouldStopAsking, timeouts, UpstreamError } from "../upstream.js";
import { PLATFORM, playerColour, playerUrl } from "./utils.js";

export const MAX_ARCHIVES = 12;
export const ARCHIVES_BEFORE_SETTLING = 3;

const SHORTEST_GAME_MS = 10_000;
const CHESSCOM_MONTH = new Intl.DateTimeFormat("en", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
});

export async function fetchGames(numberOfGames, username, gameType, colour, numberOfRatedGames = Infinity) {
  const signal = AbortSignal.timeout(timeouts.chesscomGamesMs);

  const isWanted = (game) =>
    game.rules === "chess" && game.time_class === gameType && !isAborted(game) && playerColour(game, username);
  const isOfColour = (game) => playerColour(game, username) === colour;
  const gamesInBothColours = [];
  let gamesBeforeGap = Infinity;
  let archivesRead = 0;
  let hasFoundNewest = false;
  let lastError = null;

  const leaveGap = () => {
    gamesBeforeGap = Math.min(gamesBeforeGap, gamesInBothColours.length);
  };

  const hasEnough = () => {
    const gamesNeeded = archivesRead < ARCHIVES_BEFORE_SETTLING ? numberOfGames : Math.min(numberOfGames, ENOUGH_GAMES);
    const gamesFound = gamesInBothColours.filter(isOfColour).length;
    const hasEveryRatedGame = gamesInBothColours.filter(({ rated }) => rated).length >= numberOfRatedGames;
    return gamesFound >= gamesNeeded || (hasEveryRatedGame && gamesFound >= FEWEST_GAMES);
  };

  const readUntilEnough = async (archives) => {
    for (const archive of archives) {
      let archived;
      try {
        archived = await fetchArchive(archive, signal);
      } catch (err) {
        console.log(`Continuing without ${archive}: ${err.message}`);
        leaveGap();
        lastError = err;
        archivesRead++;
        if (shouldStopAsking(err)) {
          return true;
        }
        continue;
      }

      if (!hasFoundNewest && !(archived.ageMs <= SHORTEST_GAME_MS)) {
        console.log(`No streak: ${archive} is ${archived.ageMs / 1000} s old`);
        gamesBeforeGap = 0;
      }
      if (archived.games.length === 0) {
        continue;
      }
      hasFoundNewest = true;
      archivesRead++;
      gamesInBothColours.push(...archived.games.filter(isWanted));
      if (hasEnough()) {
        leaveGap();
        return true;
      }
    }
    return false;
  };

  const listOlderArchives = async (newest) => {
    const url = `${playerUrl(username)}/games/archives`;
    try {
      const { archives = [] } = await (await fetchFromUpstream(PLATFORM, url)).json();
      return archives
        .slice(-MAX_ARCHIVES)
        .filter((archive) => archive !== newest)
        .reverse();
    } catch (err) {
      if (!gamesInBothColours.some(isOfColour)) {
        throw err;
      }
      console.log(`Continuing without ${url}: ${err.message}`);
      leaveGap();
      return [];
    }
  };

  const thisMonth = archiveOf(username, new Date());
  if (!(await readUntilEnough([thisMonth]))) {
    await readUntilEnough(await listOlderArchives(thisMonth));
  }

  if (lastError && !hasFoundNewest) {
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

export function archiveOf(username, date) {
  const { year, month } = Object.fromEntries(
    CHESSCOM_MONTH.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${playerUrl(username.toLowerCase())}/games/${year}/${month}`;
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
