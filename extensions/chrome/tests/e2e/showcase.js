import fs from "node:fs";
import { CHESSCOM_GAME_URL, fixture, LICHESS_GAME_URL, readJson } from "./fixtures.js";

const FULL_BOARD = 64;

export function readFullBoardAnalytics(file) {
  const analytics = readJson("data", file);
  const { stats, openings } = analytics.games;
  openings[0].insights.totals.win += FULL_BOARD - stats.numberOfGames;
  stats.numberOfGames = FULL_BOARD;
  return analytics;
}

const PAGE_TEXT = {
  "chesscom-showcase.html": {
    ru: [
      ['lang="en"', 'lang="ru"'],
      ["<h2>London System</h2>", "<h2>Лондонская система</h2>"],
    ],
  },
  "lichess-showcase.html": {
    ru: [
      ['lang="en"', 'lang="ru"'],
      ["5+0 • Rated • <span>Blitz</span>", "5+0 • Рейтинговая • <span>Блиц</span>"],
      ["<p>Chat room</p>", "<p>Чат</p>"],
      ["</b> Good luck!</p>", "</b> Удачи!</p>"],
      ["</b> You too</p>", "</b> И тебе</p>"],
    ],
  },
};

function translatedPage(file, language) {
  const html = fs.readFileSync(fixture("pages", file), "utf8");
  return (PAGE_TEXT[file][language] ?? []).reduce((page, [english, translated]) => {
    if (!page.includes(english)) {
      throw new Error(`"${english}" isn't in ${file}`);
    }
    return page.replace(english, translated);
  }, html);
}

export async function routeShowcases(page, language = "en") {
  await page.route("**/showcase.js", (route) => route.fulfill({ path: fixture("pages", "showcase.js") }));
  for (const [url, file] of [
    [CHESSCOM_GAME_URL, "chesscom-showcase.html"],
    [LICHESS_GAME_URL, "lichess-showcase.html"],
  ]) {
    await page.route(url, (route) => route.fulfill({ body: translatedPage(file, language), contentType: "text/html" }));
  }
}
