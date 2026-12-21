import { readFileSync } from "node:fs";
import path from "node:path";
import { readMessages } from "../chrome-messages.js";
import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  FONTS_FOLDER,
  HEADLINE_FONT,
  LICHESS_GAME_URL,
  loadedPanel,
  setLichessAccessToken,
  test,
} from "./fixtures.js";
import { readFullBoardAnalytics, routeFinishedShowcase, routeShowcases } from "./showcase.js";
import { createScenes } from "./store-scenes.js";
import { STORE_TEXTS } from "./store-texts.js";

const SCENE_URL = "https://store.test/";
const WEBSITE_PICTURES = ["better-move", "solved", "solved-card", "habit-1", "habit-2", "habit-3", "habit-4"];
const WHOLE_POSITION =
  ".ca_position { position: fixed; inset: 0 auto auto 0; z-index: 99999; width: 800px !important; height: 800px !important; max-width: none; border-radius: 0 }";

for (const language of ["en", "ru"]) {
  test.describe(language, () => {
    test.use({ extensionLanguage: language, deviceScaleFactor: 3 });

    test("the five screenshots", async ({ page, api, serviceWorker }) => {
      test.slow();
      const messages = readMessages(language);
      const pictures = new Map(
        WEBSITE_PICTURES.map((name) => [name, readFileSync(fixture("pages", "website", `${name}-${language}.png`))]),
      );
      const take = async (name, locator) => pictures.set(name, await locator.screenshot({ animations: "disabled" }));
      await routeShowcases(page, language);

      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("chesscom-analytics.json") };
      await page.goto(CHESSCOM_GAME_URL);
      await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "true");
      await take("panel", page.locator(".ca_chesscom__content"));
      await take("board", page.locator(".board"));
      const [, opening, time, clock] = await page.locator(".ca_insight").all();
      await take("strong-opening", opening);
      await take("time-trouble", time);
      await take("slowest", clock);

      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
      await setLichessAccessToken(serviceWorker);
      await page.goto(LICHESS_GAME_URL);
      await expect(loadedPanel(page, "lichess")).toBeVisible();
      for (const tab of ["openings", "clock", "results"]) {
        await page.getByRole("tab", { name: messages[tab].message }).click();
        await page.evaluate(() => document.activeElement.blur());
        await take(tab, page.locator(".ca_lichess"));
      }

      await routeFinishedShowcase(page, serviceWorker, language);
      await page.goto(LICHESS_GAME_URL);
      await expect(page.locator(".ca_postgame").getByRole("link")).toBeVisible();
      await take("card", page.locator(".ca_lichess"));
      await page.addStyleTag({ content: WHOLE_POSITION });
      const clip = { x: 0, y: 0, width: 800, height: 800 };
      pictures.set("position", await page.screenshot({ clip }));

      await page.route(`${SCENE_URL}**`, (route) => {
        const [, folder, ...names] = new URL(route.request().url()).pathname.split("/");
        if (folder === "pictures") return route.fulfill({ body: pictures.get(path.parse(names[0]).name) });
        if (folder === "fonts") return route.fulfill({ path: path.join(FONTS_FOLDER, ...names) });
        return route.fulfill({ path: fixture("pages", "store-scene.html"), contentType: "text/html" });
      });
      await page.goto(SCENE_URL);
      for (const [name, scene] of Object.entries(createScenes(language, STORE_TEXTS[language]))) {
        await page.evaluate(
          async ([lang, html]) => {
            document.documentElement.lang = lang;
            document.body.innerHTML = html;
            await Promise.all(Array.from(document.images, (image) => image.decode()));
            await document.fonts.ready;
          },
          [language, scene],
        );
        await expect(page).toHaveScreenshot([language, "screenshots", `${name}.png`]);
      }
    });
  });
}

test("small promo tile", async ({ page }) => {
  const tileUrl = "https://promo.test/tile";
  await page.route(tileUrl, (route) =>
    route.fulfill({ path: fixture("pages", "promo-tile.html"), contentType: "text/html" }),
  );
  await page.route("https://promo.test/fonts/archivo.woff2", (route) => route.fulfill({ path: HEADLINE_FONT }));
  await page.route("https://promo.test/icons/logo.png", (route) =>
    route.fulfill({ path: path.join(import.meta.dirname, "..", "..", "icons", "logo.png") }),
  );
  await page.setViewportSize({ width: 440, height: 280 });
  await page.goto(tileUrl);

  await expect(page.locator(".board i")).toHaveCount(64);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(["promo", "small-tile.png"]);
});
