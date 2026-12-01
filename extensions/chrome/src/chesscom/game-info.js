import { CHESSCOM_GAME_TYPES } from "@/shared/constants.js";

const OPPONENT_PLACEHOLDER = "Opponent"; // shown while Chess.com is looking for an opponent

export function isChesscomGamePage(location) {
  return location.pathname.startsWith("/game/");
}

/**
 * Reads the game being played from a Chess.com game page. Returns null if there's no (supported) game in progress.
 */
export function getChesscomGameInfo(document) {
  const opponent = document
    .querySelector(".player-top [data-test-element='user-tagline-username']")
    ?.textContent.trim();
  const user = document.querySelector(".player-bottom [data-test-element='user-tagline-username']")?.textContent.trim();
  const opponentClock = document.querySelector(".player-top .clock-top");
  const gameTypeIcon = document.querySelector("[data-tab='game'] .icon-font-chess");

  if (!opponent || opponent === OPPONENT_PLACEHOLDER || !user || !opponentClock || !gameTypeIcon) {
    return null;
  }

  const gameType = Array.from(gameTypeIcon.classList).find((aClass) => CHESSCOM_GAME_TYPES.has(aClass));
  if (!gameType) {
    return null;
  }

  const opponentColour = opponentClock.classList.contains("clock-white") ? "white" : "black";
  return { user, opponent, opponentColour, gameType };
}

export function isSameGameInfo(a, b) {
  return (
    a?.user === b?.user &&
    a?.opponent === b?.opponent &&
    a?.opponentColour === b?.opponentColour &&
    a?.gameType === b?.gameType
  );
}
