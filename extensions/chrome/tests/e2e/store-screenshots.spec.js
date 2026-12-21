import { readMessages } from "../chrome-messages.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CHESSCOM_GAME_URL,
  expect,
  fixture,
  LICHESS_GAME_URL,
  loadedPanel,
  setLichessAccessToken,
  test,
} from "./fixtures.js";
import { readFullBoardAnalytics, routeFinishedShowcase, routeShowcases } from "./showcase.js";
import { drawFrame } from "./store-frame.js";
import { STORE_TEXTS } from "./store-texts.js";

const TABS = ["results", "openings", "endings", "clock"];
const FRAME_URL = "https://store.test/frame";
const WIDE = { x: 56, y: 196, width: 1168, height: 660 };

const encode = (picture) => `data:image/png;base64,${picture.toString("base64")}`;
const picture = (locator) => locator.screenshot({ animations: "disabled" }).then(encode);
const websitePicture = (name) => encode(readFileSync(fixture("pages", "website", `${name}.png`)));

for (const language of ["en", "ru"]) {
  test.describe(language, () => {
    test.use({ extensionLanguage: language, deviceScaleFactor: 2 });
    const messages = readMessages(language);
    const texts = STORE_TEXTS[language];

    test.beforeEach(({ page }) => routeShowcases(page, language));

    async function expectFrame(page, name, frame) {
      await page.route(FRAME_URL, (route) => route.fulfill({ contentType: "text/html", body: drawFrame(frame) }));
      await page.goto(FRAME_URL);
      expect(await findOverflow(page)).toEqual([]);
      await expect(page).toHaveScreenshot([language, "screenshots", `${name}.png`]);
    }

    test("the panel on Chess.com", async ({ page, api }) => {
      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("chesscom-analytics.json") };
      await page.goto(CHESSCOM_GAME_URL);
      await expect(loadedPanel(page, "chesscom")).toHaveAttribute("data-open", "true");
      const { title, subtitle, notes } = texts.panel;

      await expectFrame(page, "1-panel", {
        title,
        subtitle,
        titleWidth: 740,
        pictures: [
          { src: await picture(page.locator(".ca_chesscom__content")), x: 838, y: 32, width: 386, height: 736 },
        ],
        notes: [
          { text: notes[0], right: 660, y: 392, arrow: [676, 416, 826, 376] },
          { text: notes[1], right: 660, y: 508, arrow: [676, 532, 826, 500] },
          { text: notes[2], right: 660, y: 624, arrow: [676, 648, 826, 684, -26] },
        ],
      });
    });

    test("the panel on Lichess", async ({ page, serviceWorker, api }) => {
      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
      await setLichessAccessToken(serviceWorker);
      await page.goto(LICHESS_GAME_URL);
      const panel = loadedPanel(page, "lichess");
      await expect(panel).toBeVisible();
      const pictures = [];
      for (const [i, tab] of TABS.entries()) {
        await page.getByRole("tab", { name: messages[tab].message }).click();
        await page.evaluate(() => document.activeElement.blur());
        const place = { x: 446 + (i % 2) * 404, y: 40 + Math.floor(i / 2) * 366, width: 388, height: 348 };
        pictures.push({ src: await picture(page.locator(".ca_lichess")), ...place });
      }

      await expectFrame(page, "2-lichess", { ...texts.tabs, titleWidth: 360, pictures });
    });

    test("the card after a game", async ({ page, serviceWorker, api }) => {
      api.userAnalytics = { status: 200, body: readFullBoardAnalytics("lichess-analytics.json") };
      await setLichessAccessToken(serviceWorker);
      await routeFinishedShowcase(page, serviceWorker, language);
      await page.goto(LICHESS_GAME_URL);
      await expect(page.locator(".ca_postgame").getByRole("link")).toBeVisible();
      const { title, subtitle, notes } = texts.card;

      await expectFrame(page, "3-turning-point", {
        title,
        subtitle,
        titleWidth: 470,
        pictures: [{ src: await picture(page.locator(".ca_lichess")), x: 574, y: 118, width: 650, height: 582 }],
        notes: [
          { text: notes[0], right: 1224, y: 40, arrow: [1067, 96, 1067, 250, 0] },
          { text: notes[1], right: 540, y: 690, arrow: [552, 714, 634, 658] },
        ],
      });
    });

    test("a game on the website", async ({ page }) => {
      const { title, subtitle, notes } = texts.game;

      await expectFrame(page, "4-try-again", {
        title,
        subtitle,
        titleWidth: 1168,
        pictures: [{ src: websitePicture(`game-${language}`), ...WIDE }],
        notes: [
          { text: notes[0], right: 1256, y: 312, arrow: [1140, 368, 1130, 416, 8] },
          { text: notes[1], right: 1256, y: 582, arrow: [970, 606, 740, 558] },
        ],
      });
    });

    test("the player's habits on the website", async ({ page }) => {
      const { title, subtitle, notes } = texts.games;

      await expectFrame(page, "5-habits", {
        title,
        subtitle,
        titleWidth: 1168,
        pictures: [{ src: websitePicture(`games-${language}`), ...WIDE, y: 140 }],
        notes: [
          { text: notes[0], right: 1256, y: 544, arrow: [1040, 536, 1030, 476, 8] },
          { text: notes[1], right: 1010, y: 212, arrow: [930, 268, 982, 314] },
        ],
      });
    });
  });
}

const findOverflow = (page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll("h1, header p, .note"))
      .filter((text) => {
        const { left, right, bottom } = text.getBoundingClientRect();
        return left < 0 || right > 1280 || bottom > 800;
      })
      .map(({ textContent }) => textContent),
  );

test("small promo tile", async ({ page }) => {
  const tileUrl = "https://promo.test/tile";
  await page.route(tileUrl, (route) =>
    route.fulfill({ path: fixture("pages", "promo-tile.html"), contentType: "text/html" }),
  );
  await page.route("https://promo.test/icons/logo.png", (route) =>
    route.fulfill({ path: path.join(import.meta.dirname, "..", "..", "icons", "logo.png") }),
  );
  await page.setViewportSize({ width: 440, height: 280 });
  await page.goto(tileUrl);

  await expect(page.locator(".board i")).toHaveCount(64);
  await expect(page).toHaveScreenshot(["promo", "small-tile.png"]);
});
