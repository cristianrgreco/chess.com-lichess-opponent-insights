import { finishedGame } from "../../../extensions/chrome/tests/finished-games.js";
import {
  CHESSCOM_GAME_URL,
  expect,
  loadedPanel,
  readJson,
  readPage,
  setLichessAccessToken,
  test as base,
} from "../../../extensions/chrome/tests/e2e/fixtures.js";
import {
  finishChesscomGame,
  finishLichessGame,
  LICHESS_WIDEST_COLUMN,
  openLichessGame,
} from "../../../extensions/chrome/tests/e2e/games.js";
import { withShots } from "./shots.mjs";

export { expect };

const STOCKFISH_MS = 60_000;

const SITES = {
  chesscom: {
    async open(page, { theme }) {
      const html = readPage("chesscom-game.html").replace('class="dark-mode"', `class="${theme}-mode"`);
      await page.route(CHESSCOM_GAME_URL, (route) => route.fulfill({ contentType: "text/html", body: html }));
      await page.goto(CHESSCOM_GAME_URL);
    },
    finish: finishChesscomGame,
  },
  lichess: {
    open: (page, { theme, game, width }) => openLichessGame(page, { ...game, theme, width }),
    finish: finishLichessGame,
  },
};

export const test = withShots(base).extend({
  extensionLanguage: async ({ look }, use) => use(look.language),
  extensionBuild: async ({ look }, use) => use(look.build),

  game: async ({ page, api, serviceWorker, look }, use) => {
    const { place, theme } = look;
    let game;
    await use({
      panel: loadedPanel(page, place),
      card: page.locator(".ca_postgame").first(),

      async open(kind = "whereTurned", { width = LICHESS_WIDEST_COLUMN, analytics } = {}) {
        game = finishedGame(kind);
        api.userAnalytics = { status: 200, body: analytics ?? readJson("data", `${place}-analytics.json`) };
        await setLichessAccessToken(serviceWorker);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await SITES[place].open(page, { theme, game, width });
        await expect(this.panel).toBeVisible();
      },

      async finish() {
        await SITES[place].finish(page, game);
        await expect(this.card.getByRole("link").first()).toBeVisible({ timeout: STOCKFISH_MS });
      },
    });
  },
});
