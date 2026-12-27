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

export function getChesscomGameInfo(document, location) {
  const isAgainstBot = BOT_PATH.test(location.pathname);
  if (!isAgainstBot && !isChesscomGamePage(location)) {
    return null;
  }

  const opponent = readPlayers(document)?.opponent;
  const gameType = hasTabs(document) ? getTabGameType(document) : getBoardGameType(document);

  if (!opponent || gameType === undefined) {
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
const hasTabs = (document) => document.querySelector("[data-tab]") !== null;

const GAME_TYPE_GLYPH_PREFIX = "game-time-";
const ODDS_CHESS_GLYPH = "utility-toggles";
const GAME_GLYPHS = `:is([data-glyph^='game-'], [data-glyph='${ODDS_CHESS_GLYPH}'])`;

function getTabGameType(document) {
  const glyph = document.querySelector(`[data-tab='game'] ${GAME_GLYPHS}`)?.getAttribute("data-glyph");
  if (glyph) {
    return glyph.replace(GAME_TYPE_GLYPH_PREFIX, "");
  }

  const icon = document.querySelector("[data-tab='game'] .icon-font-chess");
  return icon ? Array.from(icon.classList).find((aClass) => GAME_TYPES.has(aClass)) : undefined;
}

function getBoardGameType(document) {
  const { dataset } = document.documentElement;
  delete dataset.caGameType;
  document.dispatchEvent(new Event("ca-read-board"));
  return dataset.caGameType ?? null;
}

export function hasGameInfoChanged(current, latest) {
  if (current === null) return true;
  const isAnotherPlayer = ["opponent", "opponentColour"].some((key) => current[key] !== latest[key]);
  if (latest.gameType === null) return isAnotherPlayer;
  const isBotAfterAll = current.canLookUpOpponent && !latest.canLookUpOpponent;
  return isAnotherPlayer || current.gameType !== latest.gameType || isBotAfterAll;
}
