const GAMES_BEFORE_ASKING = 5;

export async function isTimeToAskForRating({ isWon }) {
  try {
    const { ratingRequest = {} } = await chrome.storage.sync.get("ratingRequest");
    const { hasAsked = false, games = 0 } = ratingRequest;
    if (hasAsked) return false;
    if (games >= GAMES_BEFORE_ASKING) return isWon;
    await chrome.storage.sync.set({ ratingRequest: { games: games + 1 } });
  } catch (err) {
    console.log("Couldn't tell whether to ask for a rating", err);
  }
  return false;
}

export async function saveAskedForRating() {
  try {
    await chrome.storage.sync.set({ ratingRequest: { hasAsked: true } });
  } catch (err) {
    console.log("Couldn't remember asking for a rating", err);
  }
}
