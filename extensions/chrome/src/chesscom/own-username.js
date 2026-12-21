export async function readOwnUsername() {
  try {
    const { chesscomUsername = null } = await chrome.storage.local.get("chesscomUsername");
    return chesscomUsername;
  } catch (err) {
    console.log("Couldn't read whose games these are", err);
    return null;
  }
}

export async function saveOwnUsername(chesscomUsername) {
  try {
    await chrome.storage.local.set({ chesscomUsername });
  } catch (err) {
    console.log("Couldn't remember whose games these are", err);
  }
}
