import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { encodeGame } from "../../insights/src/handoff.js";
import { readGames, toGame } from "../../insights/tests/support/games.js";

const PICTURES = path.resolve(import.meta.dirname, "../../extensions/chrome/tests/e2e/pages/website");
const PORT = 5182;
const NOW = new Date("2026-12-21T20:15:00Z");
const TURNING_POINT = "chesscom-033";
const LISTED = { lost: 21, won: 8 };
const FEWEST_MOVES = 18;
const WINS_AFTER = [1, 2, 5, 8, 9, 13, 16, 19];
const BETTER_MOVE = { from: [0.5, 4.5], to: [2.5, 3.5] };
const MISTAKES_WIDTH = 580;
const README_LANGUAGE = "en";
const PHONE = { width: 412, height: 1200 };
const LANGUAGES = [
  { language: "en", locale: "en-GB" },
  { language: "ru", locale: "ru-RU" },
];
const RATINGS = { you: 1790, opponent: 1843 };
const LOSSES = { checkmate: "checkmated", resignation: "resigned", time: "timeout" };

const recorded = readGames().filter(({ recorded: isRecorded }) => isRecorded);
function addressOfGame() {
  const game = toGame({ ...recorded.find(({ id }) => id === TURNING_POINT), ratings: RATINGS });
  const players = {
    you: { name: "You", rating: RATINGS.you },
    opponent: { name: "YourOpponent", rating: RATINGS.opponent },
  };
  return `/lichess/abcd1234#${encodeGame({ ...game, players })}`;
}

const formatClock = (seconds) => `0:${String(Math.floor(seconds / 60)).padStart(2, "0")}:${(seconds % 60).toFixed(1)}`;

const toPgn = ({ moves }) =>
  `[Event "Live Chess"]\n\n${moves
    .map(({ san, clock, ply }) => {
      const number = ply % 2 === 0 ? `${ply / 2 + 1}.` : `${(ply + 1) / 2}...`;
      return `${number} ${san}${clock === null ? "" : ` {[%clk ${formatClock(clock)}]}`}`;
    })
    .join(" ")} *`;

function readArchive() {
  const isListed = ({ site, ending, moves }) =>
    site === "chesscom" && ending in LOSSES && moves.split(" ").length >= FEWEST_MOVES;
  const [lost, won] = Object.entries(LISTED).map(([result, count]) =>
    recorded.filter((data) => isListed(data) && data.result === result).slice(0, count),
  );
  WINS_AFTER.slice(0, won.length).forEach((place, i) => lost.splice(place, 0, won[i]));
  return lost.map((data, i) => {
    const game = toGame({ ...data, ratings: RATINGS });
    const hasWon = game.result === "won";
    const you = { username: "You", rating: 1790, result: hasWon ? "win" : LOSSES[game.ending] };
    const opponent = {
      username: "YourOpponent",
      rating: 1801 + ((i * 17) % 60),
      result: hasWon ? LOSSES[game.ending] : "win",
    };
    const { initial, increment } = game.timeControl ?? { initial: 300, increment: 0 };
    return {
      url: `https://www.chess.com/game/live/${i + 1}`,
      rules: "chess",
      time_class: "blitz",
      time_control: increment ? `${initial}+${increment}` : `${initial}`,
      rated: true,
      end_time: NOW.getTime() / 1000 - 1800 - i * 5400,
      white: game.side === "white" ? you : opponent,
      black: game.side === "white" ? opponent : you,
      pgn: toPgn(game),
    };
  });
}

const server = await preview({ preview: { port: PORT, strictPort: true } });
const browser = await chromium.launch();
const games = readArchive();

async function takePractice(page) {
  const { width, height } = page.viewportSize();
  await page.setViewportSize(PHONE);
  const [parts, card] = await Promise.all([".part-picker", ".card"].map((part) => page.locator(part).boundingBox()));
  const picture = await page.screenshot({ clip: { ...parts, height: card.y + card.height - parts.y } });
  await page.setViewportSize({ width, height });
  return picture;
}

async function takePictures({ language, locale }) {
  const context = await browser.newContext({
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
    bypassCSP: true,
    timezoneId: "UTC",
    locale,
  });
  const page = await context.newPage();
  const pictures = {};
  const save = async (target, name) => {
    pictures[`${name}-${language}.png`] = await target.screenshot();
  };
  await page.clock.setFixedTime(NOW);
  await page.route("https://api.chess.com/**", (route) => {
    const isIndex = route.request().url().endsWith("/archives");
    const archives = ["https://api.chess.com/pub/player/you/games/2026/12"];
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: isIndex ? { archives } : { games: games.toReversed() },
    });
  });

  await page.goto(addressOfGame());
  await page.locator(".moments").waitFor({ timeout: 60_000 });
  await page.locator(".moments__note").waitFor({ state: "detached", timeout: 60_000 });
  await page.locator(".card .button:not(.button--main)").first().click();
  await page.locator(".card .button").first().click();
  await page.locator(".arrow--good").waitFor();
  await page.addStyleTag({ content: "[class*=label] { visibility: hidden }" });
  const board = page.locator(".game__position .board");
  const { x, y, width } = await board.boundingBox();
  const click = ([file, rank]) => page.mouse.click(x + (width * file) / 8, y + (width * rank) / 8);
  await click(BETTER_MOVE.from);
  await click(BETTER_MOVE.to);
  await page.locator(".card .mark--good").waitFor();
  await page.mouse.move(0, 0);
  const [position, story] = await Promise.all(
    [".game__position", ".game__story"].map((part) => page.locator(part).boundingBox()),
  );
  const area = {
    x: position.x - 12,
    y: position.y - 12,
    right: story.x + story.width + 12,
    bottom: position.y + position.height + 12,
  };
  pictures[`solved-${language}.png`] = await page.screenshot({
    clip: { x: area.x, y: area.y, width: area.right - area.x, height: area.bottom - area.y },
  });

  await page.evaluate(() => localStorage.setItem("players", JSON.stringify({ chesscom: "You" })));
  await page.goto("/practice");
  await page.locator(".part-picker").waitFor({ timeout: 180_000 });
  await page.locator(".card .button--main:not([aria-disabled])").waitFor({ timeout: 60_000 });
  if (language === README_LANGUAGE) pictures[`practice-${language}.png`] = await takePractice(page);
  await page.addStyleTag({
    content: `.mistake-list { position: fixed; inset: 0 auto auto 0; z-index: 9; gap: 10px; width: ${MISTAKES_WIDTH}px; margin: 0; padding: 16px 26px 8px; background: var(--card) } .mistake-list a { padding-block: 7px }`,
  });
  await save(page.locator(".mistake-list"), "mistakes");
  await context.close();
  return pictures;
}

try {
  const pictures = Object.assign({}, ...(await Promise.all(LANGUAGES.map(takePictures))));
  mkdirSync(PICTURES, { recursive: true });
  for (const [name, picture] of Object.entries(pictures)) writeFileSync(path.join(PICTURES, name), picture);
} finally {
  await browser.close();
  await server.close();
}
