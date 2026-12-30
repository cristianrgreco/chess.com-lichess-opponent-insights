import { Chess } from "chess.js";
import { readGames } from "../../../insights/tests/support/games.js";
import { card, expect, gameCalled, heading, playOn, test, title } from "./fixtures.js";
import { rememberPlayer, showChesscomGames } from "./player-games.js";

const PLAYED = readGames()
  .filter(({ recorded, id }) => recorded && id.startsWith("chesscom-"))
  .slice(0, 24)
  .map(({ id }) => id);

async function openPractice(page) {
  await showChesscomGames(page, PLAYED);
  await rememberPlayer(page);
  await page.goto("/games");
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(title(page)).toHaveText("Practice");
  await expect(card(page).getByRole("button", { name: "Play from here" })).toBeVisible();
}

function moveFrom(address) {
  const [, number, , ply] = new URL(address).searchParams.get("position").split("/");
  const { positions } = gameCalled(PLAYED[number - 1]);
  const { from, to } = new Chess(positions[ply]).moves({ verbose: true }).find(({ promotion }) => !promotion);
  return [from, to];
}

test("shows a rating for each part, and plays a position on against the computer", async ({ page }) => {
  await openPractice(page);
  await expect(page.locator(".part-picker button")).toHaveCount(3);

  await card(page).getByRole("button", { name: "Play from here" }).click();
  await expect(heading(page)).toHaveText(/^Move 1 of \d+/);
  await playOn(page.locator(".board"))(...moveFrom(page.url()));
  await expect(heading(page)).not.toHaveText(/^Move 1 of/);
});
