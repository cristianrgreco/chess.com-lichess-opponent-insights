import { CHESSCOM_GAME_TYPES } from "@/shared/constants.js";

const GUEST_PATTERN = /^Guest\d+$/;
const GAME_PATH = /^\/(?:live\/|daily\/)?game\//;
const USERNAME_PATTERN = /^[A-Za-z0-9_-]+$/;

export function isChesscomGamePage(location) {
  return GAME_PATH.test(location.pathname);
}

export function isChesscomBotGame(location) {
  return location.pathname.startsWith("/game/computer/");
}

export function getChesscomGameInfo(document) {
  const opponent = document
    .querySelector(".player-top [data-test-element='user-tagline-username']")
    ?.textContent.trim();
  const user = document.querySelector(".player-bottom [data-test-element='user-tagline-username']")?.textContent.trim();
  const opponentClock = document.querySelector(".player-top .clock-top");
  const gameType = getGameType(document);

  if (!opponent || !user || !opponentClock || !CHESSCOM_GAME_TYPES.has(gameType)) {
    return null;
  }

  const opponentIsGuest = GUEST_PATTERN.test(opponent);
  if (!opponentIsGuest && !hasCountryFlag(document.querySelector(".player-top"))) {
    return null;
  }

  const opponentColour = opponentClock.classList.contains("clock-white") ? "white" : "black";
  const canLookUpOpponent = !opponentIsGuest && USERNAME_PATTERN.test(opponent);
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
  return icon ? Array.from(icon.classList).find((aClass) => CHESSCOM_GAME_TYPES.has(aClass)) : undefined;
}

export function isSameGameInfo(a, b) {
  return (
    a?.user === b?.user &&
    a?.opponent === b?.opponent &&
    a?.opponentColour === b?.opponentColour &&
    a?.gameType === b?.gameType
  );
}
