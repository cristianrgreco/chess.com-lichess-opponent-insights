import { fetchFromUpstream } from "../upstream.js";
import { PLATFORM, playerUrl } from "./utils.js";

export async function fetchGames(numberOfGames, username, gameType, colour) {
  const { archives = [] } = await (await fetchFromUpstream(PLATFORM, `${playerUrl(username)}/games/archives`)).json();

  const games = [];

  for (let i = archives.length - 1; i >= 0 && games.length < numberOfGames; i--) {
    const { games: archiveGames = [] } = await (await fetchFromUpstream(PLATFORM, archives[i])).json();

    const matchingGames = archiveGames.filter(
      (game) => game.rules === "chess" && game.time_class === gameType && playerColour(game, username) === colour,
    );

    games.push(...matchingGames.slice(-(numberOfGames - games.length)));
  }

  return games.sort((a, b) => b.end_time - a.end_time);
}

function playerColour(game, username) {
  return game.white.username.toLowerCase() === username.toLowerCase() ? "white" : "black";
}
