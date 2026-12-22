import { addressOf, card, expect, gameCalled, heading, test, title } from "./fixtures.js";
import { everythingRead, LISTED, rows, showGames, status } from "./player-games.js";

test("explains a game carried in the link, without asking either site", async ({ page }) => {
  const outside = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://localhost")) outside.push(request.url());
  });

  await page.goto(addressOf(gameCalled("chesscom-031")));

  await expect(title(page)).toHaveText("Winning twice, then lost");
  await expect(heading(page)).toHaveText("Move 14 decided it");
  await expect(card(page)).toContainText("They were already threatening Bxa4, taking your queen.");
  expect(outside).toEqual([]);
});

test("lets you try the move again, and answers a bad and a good move", async ({ page }) => {
  await page.goto(addressOf(gameCalled("chesscom-031")));
  await page.getByRole("button", { name: "Try it yourself" }).click();
  await expect(heading(page)).toHaveText("What would you play?");

  await page.getByRole("button", { name: "c3, knight, White" }).click();
  await page.getByRole("button", { name: "d5", exact: true }).click();
  await expect(heading(page)).toHaveText("Nd5 isn’t it");
  await expect(card(page)).toContainText("Bxa4");

  await page.getByRole("button", { name: "Take it back" }).click();
  await page.getByRole("button", { name: "a4, queen, White" }).click();
  await page.getByRole("button", { name: "c2, bishop, Black" }).click();
  await expect(heading(page)).toHaveText("Qxc2 works");
  await expect(card(page).getByRole("button", { name: "Take it back" })).toHaveCount(0);

  await page.getByRole("button", { name: "See what comes next" }).click();
  await expect(heading(page)).toHaveText("14.Qxc2");
  await expect(card(page)).toContainText(/The engine’s line: 14\.Qxc2 \S+ 15\.\S+/);
});

test("reads the games quietly in the background, and shows what lost games have in common", async ({ page }) => {
  await showGames(page, LISTED);
  await expect(status(page).getByRole("progressbar", { name: /Reading in the background: \d of 6/ })).toHaveAttribute(
    "aria-valuemax",
    "6",
  );
  await expect.poll(() => page.workers().length).toBeGreaterThan(0);
  expect(page.workers().length).toBeLessThanOrEqual(6);

  const clock = page.getByRole("button", { name: /Lost on the clock, not on the board/ });
  await clock.click();
  await expect(clock).toHaveAttribute("aria-pressed", "true");
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("Winning, but out of time");
  await clock.click();
  await page.getByLabel("Sort by").selectOption("lessons");
  await expect(rows(page).first()).toContainText(/Winning/);

  await everythingRead(page);
  await expect(page.locator(".game-row__why:not(:empty)")).toHaveCount(LISTED.length);
  await expect(page.locator(".game-row__chances .chart")).toHaveCount(LISTED.length);
  expect(page.workers()).toHaveLength(0);
});
