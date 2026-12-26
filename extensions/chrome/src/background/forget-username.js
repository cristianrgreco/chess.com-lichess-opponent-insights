export function forgetSavedUsername() {
  chrome.runtime.onInstalled.addListener(() => chrome.storage.local.remove("chesscomUsername"));
}
