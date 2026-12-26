import { findPlaces, readName } from "@/chesscom/read-name.js";

const GAME_TYPES = new Set(["bullet", "blitz", "rapid"]);
const GUEST_PATTERN = /^Guest\d+$/;
const GAME_PATH = /^\/(?:live\/|daily\/)?game\//;
const BOT_PATH = /^\/(?:game|play)\/computer(?:\/|$)/;
const USERNAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const OUTGOING_PLAYER = ".player-playerContent.v-leave-active";

export function isChesscomGamePage(location) {
  return GAME_PATH.test(location.pathname);
}

export function getChesscomGameInfo(document, location, ownUsername = null) {
  const isAgainstBot = BOT_PATH.test(location.pathname);
  if (!isAgainstBot && !isChesscomGamePage(location)) {
    return null;
  }

  if (document.querySelector(OUTGOING_PLAYER)) {
    return null;
  }

  const places = findPlaces(document, ownUsername);
  const opponent = readName(document, places.opponent);
  const user = readName(document, places.you);
  const opponentClock = document.querySelector(`.player-${places.opponent} .clock-${places.opponent}`);
  const gameType = getGameType(document);

  if (!opponent || !user || !opponentClock || !GAME_TYPES.has(gameType)) {
    return null;
  }

  const opponentIsGuest = GUEST_PATTERN.test(opponent);
  if (!opponentIsGuest && !hasCountryFlag(document.querySelector(`.player-${places.opponent}`))) {
    return null;
  }

  const opponentColour = opponentClock.classList.contains("clock-white") ? "white" : "black";
  const canLookUpOpponent = !isAgainstBot && !opponentIsGuest && USERNAME_PATTERN.test(opponent);
  return { user, opponent, opponentColour, gameType, canLookUpOpponent };
}

function hasCountryFlag(player) {
  return player.querySelector("[data-user-block-part='flag']") !== null;
}

const GAME_TYPE_GLYPH_PREFIX = "game-time-";

function getGameType(document) {
  const glyph = document
    .querySelector(`[data-tab='game'] [data-glyph^='${GAME_TYPE_GLYPH_PREFIX}']`)
    ?.getAttribute("data-glyph");
  if (glyph) {
    return glyph.slice(GAME_TYPE_GLYPH_PREFIX.length);
  }

  const icon = document.querySelector("[data-tab='game'] .icon-font-chess");
  return icon ? Array.from(icon.classList).find((aClass) => GAME_TYPES.has(aClass)) : undefined;
}

export function hasGameInfoChanged(current, latest) {
  if (current === null) return true;
  const isAnotherGame = ["opponent", "opponentColour", "gameType"].some((key) => current[key] !== latest[key]);
  const isBotAfterAll = current.canLookUpOpponent && !latest.canLookUpOpponent;
  return isAnotherGame || isBotAfterAll;
}
