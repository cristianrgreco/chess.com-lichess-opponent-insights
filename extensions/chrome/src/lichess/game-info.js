import { LICHESS_GAME_TYPES } from "@/shared/constants.js";

const GAME_TYPES_BY_LABEL = { ultrabullet: "ultraBullet" };

export function isLichessGamePage(document) {
  return document.title.includes("Play ");
}

export function getLichessGameInfo(document) {
  const user = document.querySelector("#user_tag")?.textContent.trim();
  const opponent = Array.from(document.querySelectorAll(".game__meta .player .user-link"))
    .map((userLink) => ({
      name: userLink.getAttribute("href")?.split("/").pop(),
      colour: userLink.closest(".player").classList.contains("white") ? "white" : "black",
    }))
    .find((player) => player.name && player.name.toLowerCase() !== user?.toLowerCase());
  const gameTypeLabel = document
    .querySelector(".game__meta .header .setup span[title]")
    ?.textContent.trim()
    .toLowerCase();
  const gameType = GAME_TYPES_BY_LABEL[gameTypeLabel] ?? gameTypeLabel;

  if (!user || !opponent || !LICHESS_GAME_TYPES.has(gameType)) {
    return null;
  }
  return { user, opponent: opponent.name, opponentColour: opponent.colour, gameType };
}
