const LONGEST_UPDATE_MS = 1_000;

export const LOGO_URL = chrome.runtime.getURL("icons/logo_128x128.png");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hasLogo = () =>
  fetch(LOGO_URL, { cache: "no-store" }).then(
    ({ ok }) => ok,
    () => false,
  );

let onRemoved = () => {};

export async function isInstalled() {
  if (chrome.runtime?.id || (await hasLogo())) return true;
  await wait(LONGEST_UPDATE_MS);
  if (await hasLogo()) return true;
  onRemoved();
  return false;
}

export function whenRemoved(callback) {
  onRemoved = callback;
  window.addEventListener("focus", isInstalled);
}
