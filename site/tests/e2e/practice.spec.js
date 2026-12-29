import { card, expect, heading, isExplained, test, title } from "./fixtures.js";
import { everythingRead, rows, showGames, status } from "./player-games.js";
import { keepStockfishFromStarting } from "./recorded-engine.js";

const PRACTICE = ["chesscom-031", "chesscom-014", "chesscom-003"];
const UNRECORDED = "chesscom-015";
const question = (page) => page.locator(".practice__progress span");

test("replays the player's own mistakes, says why each answer works, and sums up", async ({ page }) => {
  await showGames(page, PRACTICE);
  await everythingRead(page);
  await page.getByRole("link", { name: "Replay your mistakes" }).click();
  await expect(question(page)).toHaveText("1 of 3");
  await expect(card(page)).toContainText("They were already threatening Bxa4, taking your queen.");

  await page.getByRole("button", { name: "a4, queen, White" }).click();
  await page.getByRole("button", { name: "c2, bishop, Black" }).click();
  await expect(heading(page)).toHaveText("Qxc2 works");
  await expect(card(page)).toContainText("That takes their bishop. Bxa4 can’t win your queen any more.");
  await expect(card(page)).toContainText("Nb5 left you at 4%.");
  await expect(card(page).getByRole("heading", { name: "Next time" })).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Take it back" })).toHaveCount(0);
  await page.getByRole("button", { name: "See what follows Qxc2" }).click();
  await expect(heading(page)).toHaveText(/^After \d+\.Qxc2$/);
  await expect(card(page)).toContainText(/The engine expects \d+…\S+ \d+\.\S+/);
  await page.getByRole("button", { name: "Next one" }).click();

  await expect(question(page)).toHaveText("2 of 3");
  await page.reload();
  await expect(question(page)).toHaveText("2 of 3");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(question(page)).toHaveText("3 of 3");
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(page.locator(".arrow--good")).toHaveCount(1);
  await page.getByRole("button", { name: /, queen, White/ }).click();
  await page.getByRole("button", { name: /^h8, rook/ }).click();
  await expect(page.getByRole("button", { name: "See how you did" })).toBeVisible();
  await page.getByRole("link", { name: "See the whole game" }).click();
  await expect(page).toHaveURL(/\/chesscom\/3#/);
  await isExplained(page);
  await page.goBack();

  await expect(title(page)).toHaveText("You found 1 of 3");
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).filter({ hasText: "Found first time" })).toContainText("The move was Qxc2");
  await expect(rows(page).filter({ hasText: "To look at again" })).toHaveCount(2);
  await expect(page.getByText("come back tomorrow")).toBeVisible();
  await page.getByRole("button", { name: "Replay more" }).click();
  await expect(title(page)).toHaveText("That’s all for today");
});

test("starts replaying with the first position found, without waiting for the rest", async ({ page }) => {
  await keepStockfishFromStarting(page);
  await showGames(page, [...PRACTICE, UNRECORDED]);
  await page.goto("/practice");

  await expect(heading(page)).toHaveText("What would you play?");
  expect(await status(page).count()).toEqual(0);
  await expect(question(page)).toHaveText("1 of 5");
});
