import { readPlayers } from "@/chesscom/players.js";

const GAME_TYPES = new Set(["bullet", "blitz", "rapid"]);
const GUEST_PATTERN = /^Guest\d+$/;
const GAME_PATH = /^\/(?:live\/|daily\/)?game\//;
const BOT_PATH = /^\/(?:game|play)\/computer(?:\/|$)/;
const USERNAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const FLAG = "[data-user-block-part='flag'], .cc-country-flag-component";

export function isChesscomGamePage(location) {
  return GAME_PATH.test(location.pathname);
}

export function getChesscomGameInfo(document, location, lastGameType = null) {
  const isAgainstBot = BOT_PATH.test(location.pathname);
  if (!isAgainstBot && !isChesscomGamePage(location)) {
    return null;
  }

  const opponent = readPlayers(document)?.opponent;
  const gameType = getGameType(document) ?? (isInFocusMode(document) ? lastGameType : null);

  if (!opponent || !gameType) {
    return null;
  }

  const opponentIsGuest = GUEST_PATTERN.test(opponent.name);
  if (!opponentIsGuest && !hasCountryFlag(opponent.element)) {
    return null;
  }

  const canLookUpOpponent =
    !isAgainstBot && !opponentIsGuest && GAME_TYPES.has(gameType) && USERNAME_PATTERN.test(opponent.name);
  return { opponent: opponent.name, opponentColour: opponent.side, gameType, canLookUpOpponent };
}

const hasCountryFlag = (player) => player.querySelector(FLAG) !== null;
const isInFocusMode = (document) => document.querySelector("[data-tab]") === null;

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
