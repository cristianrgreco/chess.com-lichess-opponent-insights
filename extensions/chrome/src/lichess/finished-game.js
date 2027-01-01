import { otherSide, SHORTEST_GAME } from "@insights/board.js";

const GAME_PATH = /^\/(?:game\/)?(\w{8})(?:\w{4})?(?:\/(?:white|black))?\/?$/;
const MOVES_PLAYED = /\bafter (\d+) moves?\b/;
const DELAYS_MS = [0, 1000, 2000, 4000];
const LONGEST_WAIT_MS = 10_000;
const TOO_MANY_REQUESTS = 429;

export const getLichessGameId = ({ pathname }) => pathname.match(GAME_PATH)?.[1] ?? null;

export const isLichessGameOver = (document) =>
  Boolean(document.querySelector(".result-wrap .result")?.textContent.trim());

export function hasFinishedWithEnoughMoves(document) {
  if (!document.querySelector(".game__meta .status")) return false;
  const description = document.querySelector('meta[property="og:description"]')?.content ?? "";
  return Number(description.match(MOVES_PLAYED)?.[1]) > SHORTEST_GAME / 2;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchFinishedLichessGame({ location, opponentColour }, signal) {
  const id = getLichessGameId(location);
  if (id === null) return null;
  const address = `${location.origin}/game/export/${id}?clocks=true&evals=false&opening=false`;
  const options = {
    headers: { Accept: "application/json" },
    credentials: "omit",
    signal: AbortSignal.timeout(LONGEST_WAIT_MS),
  };
  for (const delay of DELAYS_MS) {
    await wait(delay);
    if (signal.aborted) return null;
    const uncachedAddress = `${address}&at=${Date.now()}`;
    const response = await fetch(delay === 0 ? address : uncachedAddress, options);
    if (response.status === TOO_MANY_REQUESTS) return null;
    const game = response.ok ? await response.json() : null;
    if (signal.aborted) return null;
    if (game && !["created", "started"].includes(game.status)) {
      return { site: "lichess", side: otherSide(opponentColour), export: game };
    }
  }
  return null;
}
