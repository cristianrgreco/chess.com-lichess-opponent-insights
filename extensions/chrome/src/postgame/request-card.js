export async function requestCard(payload) {
  try {
    return await chrome.runtime.sendMessage({ action: "FIND_POSTGAME_CARD", payload });
  } catch (err) {
    console.log("Couldn't ask for the postgame card", err);
    return null;
  }
}
