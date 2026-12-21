import { expect } from "@playwright/test";
import { encodeGame } from "../../../insights/src/handoff.js";
import { readGames, toGame } from "../../../insights/tests/support/games.js";

export const gameCalled = (id) => toGame(readGames().find((game) => game.id === id));

export function addressOf(game, { card = false, move = null, lang = "en" } = {}) {
  const fromCard = card ? `&from=card${move === null ? "" : `&move=${move}`}` : "";
  return `/${game.site}/${game.id}?lang=${lang}#${encodeGame(game)}${fromCard}`;
}

export const card = (page) => page.locator(".card").first();
export const heading = (page) => card(page).getByRole("heading", { level: 2 });

export async function isExplained(page) {
  await expect(page.locator(".advice")).toBeVisible();
  await expect(page.getByText("Working out why")).toHaveCount(0);
}

export function playOn(board) {
  const press = (square) => board.getByRole("button", { name: new RegExp(`^${square}\\b`) }).press("Enter");
  return async (from, to) => {
    await press(from);
    await press(to);
  };
}

export const rememberPlayer = (page) =>
  page.addInitScript(() => localStorage.setItem("players", JSON.stringify({ chesscom: "somebody" })));
