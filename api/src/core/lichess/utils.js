export const PLATFORM = "lichess";
export const LICHESS_API = "https://lichess.org/api";

export function userUrl(username) {
  return `${LICHESS_API}/user/${encodeURIComponent(username)}`;
}

export function playerColour(game, username) {
  return game.players.white.user?.id === username.toLowerCase() ? "white" : "black";
}

export function flipColour(colour) {
  return colour === "white" ? "black" : "white";
}

export function authorisationHeaders(authorisation) {
  return authorisation ? { Authorization: authorisation } : {};
}
