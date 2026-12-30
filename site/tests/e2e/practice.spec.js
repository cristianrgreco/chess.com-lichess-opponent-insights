import { Chess } from "chess.js";
import { card, expect, gameCalled, heading, playOn, test } from "./fixtures.js";
import { openPractice, PRACTISED } from "./player-games.js";

function moveFrom(address) {
  const [, number, , ply] = new URL(address).searchParams.get("position").split("/");
  const { positions } = gameCalled(PRACTISED[number - 1]);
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
