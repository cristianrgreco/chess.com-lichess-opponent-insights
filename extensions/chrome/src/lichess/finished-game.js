const GAME_PATH = /^\/(?:game\/)?(\w{8})(?:\w{4})?(?:\/(?:white|black))?\/?$/;
const RETRY_DELAYS_MS = [700, 1500, 3000, 6000, 12_000];
const TOO_MANY_REQUESTS = 429;

export const getLichessGameId = ({ pathname }) => pathname.match(GAME_PATH)?.[1] ?? null;

export const isLichessGameOver = (document) =>
  Boolean(document.querySelector(".result-wrap .result")?.textContent.trim());

export const isPlayingOnLichess = (document) =>
  document.body.classList.contains("playing") && !isLichessGameOver(document);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchFinishedLichessGame({ location, opponentColour }, signal) {
  const id = getLichessGameId(location);
  if (id === null) return null;
  for (const delay of RETRY_DELAYS_MS) {
    await wait(delay);
    if (signal.aborted) return null;
    const response = await fetch(`${location.origin}/game/export/${id}?clocks=true&evals=false&opening=false`, {
      headers: { Accept: "application/json" },
      credentials: "omit",
      signal,
    });
    if (response.status === TOO_MANY_REQUESTS) return null;
    const game = response.ok ? await response.json() : null;
    if (game && !["created", "started"].includes(game.status)) {
      return { site: "lichess", side: opponentColour === "white" ? "black" : "white", export: game };
    }
  }
  return null;
}
