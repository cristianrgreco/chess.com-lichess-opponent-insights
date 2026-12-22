const GAMES_BEFORE_ASKING = 5;

export async function shouldAskForRating() {
  try {
    const { ratingRequest = {} } = await chrome.storage.sync.get("ratingRequest");
    const { isClosed = false, games = 0 } = ratingRequest;
    if (isClosed || games >= GAMES_BEFORE_ASKING) return !isClosed;
    await chrome.storage.sync.set({ ratingRequest: { games: games + 1 } });
  } catch (err) {
    console.log("Couldn't tell whether to ask for a rating", err);
  }
  return false;
}

export async function saveRatingRequestClosed() {
  try {
    await chrome.storage.sync.set({ ratingRequest: { isClosed: true } });
  } catch (err) {
    console.log("Couldn't remember to stop asking for a rating", err);
  }
}
