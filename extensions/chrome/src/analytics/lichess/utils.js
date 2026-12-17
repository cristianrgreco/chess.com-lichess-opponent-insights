export const PLATFORM = "lichess";
export const LICHESS_API = "https://lichess.org/api";

export function userUrl(username) {
  return `${LICHESS_API}/user/${encodeURIComponent(username)}`;
}

export function gameResult(game, colour) {
  if (!game.winner) {
    return "draw";
  }
  return game.winner === colour ? "win" : "lose";
}
