import { store } from "@/shared/storage.js";

const RATING_REQUEST = "ratingRequest";
const GAMES_BEFORE_ASKING = 5;

export async function shouldAskForRating({ address }) {
  try {
    const { pathname: game } = new URL(address);
    const { [RATING_REQUEST]: saved = {} } = await chrome.storage.sync.get(RATING_REQUEST);
    const { isClosed = false, games = 0, counted = [] } = saved;
    if (isClosed || games >= GAMES_BEFORE_ASKING) return !isClosed;
    if (counted.includes(game)) return false;
    await store("sync", RATING_REQUEST, { games: games + 1, counted: [...counted, game] });
  } catch (err) {
    console.log("Couldn't tell whether to ask for a rating", err);
  }
  return false;
}

export const saveRatingRequestClosed = () => store("sync", RATING_REQUEST, { isClosed: true });
