export const PLATFORM = "chesscom";
export const CHESSCOM_API = "https://api.chess.com/pub";

export function playerUrl(username) {
  return `${CHESSCOM_API}/player/${encodeURIComponent(username)}`;
}

export function playerColour(game, username) {
  return ["white", "black"].find((colour) => game[colour].username.toLowerCase() === username.toLowerCase());
}

export function flipColour(colour) {
  return colour === "white" ? "black" : "white";
}

export function chesscomDateToString(date) {
  return new Date(date * 1000).toISOString();
}
