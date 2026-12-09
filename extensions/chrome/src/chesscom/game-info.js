import { CHESSCOM_GAME_TYPES } from "@/shared/constants.js";

// Guests, e.g. "Guest1498091042", have no profile or games
const GUEST_PATTERN = /^Guest\d+$/;

export function isChesscomGamePage(location) {
  return location.pathname.startsWith("/game/");
}

/**
 * Reads the game being played from a Chess.com game page. Returns null if there's no (supported) game in progress.
 * `opponentIsGuest` is true for a game against a guest, who has no games to analyse.
 */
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
    return null; // Chess.com is still looking for an opponent
  }

  const opponentColour = opponentClock.classList.contains("clock-white") ? "white" : "black";
  return { user, opponent, opponentColour, gameType, opponentIsGuest };
}

/**
 * Members' names come with their country's flag, members without one set included. While Chess.com is looking for an
 * opponent it shows a placeholder name without one, in the user's language, e.g. "Opponent", "Противник" or
 * "Adversário".
 */
function hasCountryFlag(player) {
  return player.querySelector("[data-user-block-part='flag']") !== null;
}

const GAME_TYPE_GLYPH_PREFIX = "game-time-";

/**
 * The game type from the game tab's icon: an SVG glyph, e.g. `<svg data-glyph="game-time-blitz">`, or, on older
 * pages, an icon font class, e.g. `<span class="icon-font-chess blitz">`.
 */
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
