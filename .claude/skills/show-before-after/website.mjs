import { addressOf, card, expect, gameCalled, test as base } from "../../../site/tests/e2e/fixtures.js";
import { everythingRead, LISTED, rememberPlayer, showChesscomGames } from "../../../site/tests/e2e/player-games.js";
import { withShots } from "./shots.mjs";

export { card, expect };

export const test = withShots(base).extend({
  openGame: async ({ page }, use) => {
    await use(async (id) => {
      await page.goto(addressOf(gameCalled(id)));
      await expect(page.locator(".advice")).toBeVisible();
      await expect(page.locator(".moments")).toBeVisible();
      await expect(page.locator(".moments__note")).toHaveCount(0);
    });
  },

  openList: async ({ page }, use) => {
    await use(async (ids = LISTED) => {
      await showChesscomGames(page, ids);
      await rememberPlayer(page);
      await page.goto("/games");
      await everythingRead(page);
    });
  },
});
