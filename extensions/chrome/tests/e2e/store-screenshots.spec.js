import { readFileSync } from "node:fs";
import path from "node:path";
import { LANGUAGES, readMessages } from "../chrome-messages.js";
import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  FONTS_FOLDER,
  HEADLINE_FONT,
  LICHESS_GAME_URL,
  loadedPanel,
  readPage,
  setLichessAccessToken,
  test,
} from "./fixtures.js";
import { readFullBoardAnalytics, routeFinishedShowcase, routeShowcases } from "./showcase.js";
import { createScenes } from "./store-scenes.js";
import { STORE_TEXTS } from "./store-texts.js";

const START_OF_THE_GAME = [
  ["rnbqkb1r/ppp2ppp/4pn2/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R", "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"],
  ["4:41", "5:00"],
  ["4:37", "5:00"],
];
const showcasePage = (language) => readPage("chesscom-showcase.html").replace('lang="en"', `lang="${language}"`);
const WEBSITE_BOARD = `
  .board .light { background: #f0d9b5 }
  .board .dark { background: #b58863 }
  .board i { padding: 2% }
  .board svg { width: 100%; height: auto; stroke: none }
`;
const WEBSITE_PIECES = JSON.parse(readFileSync(fixture("pages", "website", "pieces.json"), "utf8"));
const SCENE_URL = "https://store.test/";
const WEBSITE_PICTURES = ["answer", "answer-card", "habits"];

function drawPieces(pieces) {
  const board = document.querySelector("[data-fen]");
  const squares = Array.from(board.dataset.fen.replace(/\d/g, (empty) => " ".repeat(empty)).replaceAll("/", ""));
  squares.reverse().forEach((piece, i) => {
    const colour = piece === piece.toUpperCase() ? "w" : "b";
    board.children[i].innerHTML = pieces[`${colour}${piece.toUpperCase()}`] ?? "";
  });
}

for (const language of LANGUAGES) {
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
      await page.route(CHESSCOM_GAME_URL, async (route) => {
        const html = START_OF_THE_GAME.reduce((page, [from, to]) => page.replace(from, to), showcasePage(language));
        return route.fulfill({ body: html, contentType: "text/html" });
      });
      await page.goto(CHESSCOM_GAME_URL);
      await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "true");
      await take("panel", page.locator(".ca_chesscom__content"));
      await page.addStyleTag({ content: WEBSITE_BOARD });
      await page.evaluate(drawPieces, WEBSITE_PIECES);
      await take("game", page.locator(".layout > div").first());

      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
      await setLichessAccessToken(serviceWorker);
      await page.goto(LICHESS_GAME_URL);
      await expect(loadedPanel(page, "lichess")).toBeVisible();
      await page.getByRole("tab", { name: messages.results.message }).click();
      await page.evaluate(() => document.activeElement.blur());
      await take("results", page.locator(".ca_lichess"));

      await routeFinishedShowcase(page, serviceWorker, language);
      await page.goto(LICHESS_GAME_URL);
      await expect(page.locator(".ca_postgame").getByRole("link")).toBeVisible();
      await take("card", page.locator(".ca_postgame"));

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
  await page.route("https://promo.test/pictures/mistake.png", (route) =>
    route.fulfill({ path: fixture("pages", "website", "mistake-en.png") }),
  );
  await page.setViewportSize({ width: 440, height: 280 });
  await page.goto(tileUrl);

  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(["promo", "small-tile.png"]);
});
