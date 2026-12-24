import fs from "node:fs";
import { finishedGame, toLichessExport } from "../finished-games.js";
import { CHESSCOM_GAME_URL, fixture, LICHESS_GAME_URL, readJson } from "./fixtures.js";
import { answerAnalysisWith, LICHESS_EXPORT_URL, LICHESS_WIDEST_COLUMN } from "./games.js";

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

function replaceAll(html, replacements, file) {
  return replacements.reduce((page, [before, after]) => {
    if (!page.includes(before)) {
      throw new Error(`"${before}" isn't in ${file}`);
    }
    return page.replace(before, after);
  }, html);
}

const translatedPage = (file, language) =>
  replaceAll(fs.readFileSync(fixture("pages", file), "utf8"), PAGE_TEXT[file][language] ?? [], file);

export async function routeShowcases(page, language = "en") {
  await page.route("**/showcase.js", (route) => route.fulfill({ path: fixture("pages", "showcase.js") }));
  for (const [url, file] of [
    [CHESSCOM_GAME_URL, "chesscom-showcase.html"],
    [LICHESS_GAME_URL, "lichess-showcase.html"],
  ]) {
    await page.route(url, (route) => route.fulfill({ body: translatedPage(file, language), contentType: "text/html" }));
  }
}

const RESIGNED = { en: "Black resigned", ru: "Чёрные сдались" };

export async function routeFinishedShowcase(page, serviceWorker, language = "en") {
  const { finalPosition, cards } = readJson("data", "showcase-card.json");
  const file = "lichess-showcase.html";
  const html = replaceAll(
    translatedPage(file, language),
    [
      ["grid-template-columns: 340px", `grid-template-columns: ${LICHESS_WIDEST_COLUMN}px`],
      ["rnbqkb1r/ppp2ppp/4pn2/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R", finalPosition.split(" ")[0]],
      ["<span>1</span><span>d4</span><span>d5</span>", "<span>15</span><span>Bg5+</span><span>Nf6</span>"],
      ["<span>2</span><span>Bf4</span><span>Nf6</span>", "<span>16</span><span>Bxf6+</span><span>Kd7</span>"],
      ["<span>3</span><span>e3</span><span>e6</span>", "<span>17</span><span>Bxd8</span><span>Kxd8</span>"],
      ["<span>4</span><span>Nf3</span>", "<span>18</span><span>Rf8+</span><span>Kd7</span>"],
      [
        "<p><b>You</b><span>1790</span>",
        `<div class="result-wrap"><b class="result">1-0</b> <span>${RESIGNED[language]}</span></div><p><b>You</b><span>1790</span>`,
      ],
    ],
    file,
  );
  await answerAnalysisWith(serviceWorker, cards[language]);
  await page.route(LICHESS_EXPORT_URL, (route) =>
    route.fulfill({ json: toLichessExport(finishedGame("whereTurned")) }),
  );
  await page.route(LICHESS_GAME_URL, (route) => route.fulfill({ body: html, contentType: "text/html" }));
}
