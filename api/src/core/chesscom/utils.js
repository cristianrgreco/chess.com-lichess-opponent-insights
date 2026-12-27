export const PLATFORM = "chesscom";
export const CHESSCOM_API = "https://api.chess.com/pub";

export function playerUrl(username) {
  return `${CHESSCOM_API}/player/${encodeURIComponent(username)}`;
}

export function playerColour(game, username) {
  return game.white.username.toLowerCase() === username.toLowerCase() ? "white" : "black";
}

export function flipColour(colour) {
  return colour === "white" ? "black" : "white";
}

export function chesscomDateToString(date) {
  return new Date(date * 1000).toISOString();
}
