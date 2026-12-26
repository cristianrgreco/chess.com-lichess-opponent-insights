import { getChesscomGameInfo, hasGameInfoChanged } from "@/chesscom/game-info.js";
import { readOwnUsername } from "@/chesscom/own-username.js";

const SETTLING_MS = 250;

export function watchChesscomGame(onGameInfo) {
  let ownUsername;
  let latest = null;
  let shown = null;
  let timer = null;

  function show() {
    if (!hasGameInfoChanged(shown, latest)) return;
    console.log("Game info", latest);
    shown = latest;
    onGameInfo(latest);
  }

  function check() {
    if (ownUsername === undefined) return;
    const gameInfo = getChesscomGameInfo(document, document.location, ownUsername);
    if (!gameInfo || !hasGameInfoChanged(latest, gameInfo)) return;
    latest = gameInfo;
    clearTimeout(timer);
    if (shown === null) show();
    else timer = setTimeout(show, SETTLING_MS);
  }

  async function recogniseYou() {
    ownUsername = await readOwnUsername(ownUsername ?? null);
    check();
  }

  recogniseYou();
  const observer = new MutationObserver(check);
  observer.observe(document.body, { characterData: true, childList: true, subtree: true });
  navigation.addEventListener("currententrychange", recogniseYou);

  return () => {
    clearTimeout(timer);
    observer.disconnect();
    navigation.removeEventListener("currententrychange", recogniseYou);
  };
}
