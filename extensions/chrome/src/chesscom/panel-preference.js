export async function readPanelOpen() {
  try {
    const { chesscomPanelOpen = true } = await chrome.storage.local.get("chesscomPanelOpen");
    return chesscomPanelOpen;
  } catch (err) {
    console.log("Couldn't read whether the panel was open", err);
    return true;
  }
}

export async function savePanelOpen(chesscomPanelOpen) {
  try {
    await chrome.storage.local.set({ chesscomPanelOpen });
  } catch (err) {
    console.log("Couldn't save whether the panel is open", err);
  }
}
