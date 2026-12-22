import { store } from "@/shared/storage.js";

const RATING_REQUEST = "ratingRequest";
const GAMES_BEFORE_ASKING = 5;

export async function shouldAskForRating() {
  try {
    const { [RATING_REQUEST]: saved = {} } = await chrome.storage.sync.get(RATING_REQUEST);
    const { isClosed = false, games = 0 } = saved;
    if (isClosed || games >= GAMES_BEFORE_ASKING) return !isClosed;
    await store("sync", RATING_REQUEST, { games: games + 1 });
  } catch (err) {
    console.log("Couldn't tell whether to ask for a rating", err);
  }
  return false;
}

export const saveRatingRequestClosed = () => store("sync", RATING_REQUEST, { isClosed: true });
