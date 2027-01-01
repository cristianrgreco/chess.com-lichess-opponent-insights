import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { encodeGame } from "../../insights/src/handoff.js";
import { readGames, toGame } from "../../insights/tests/support/games.js";

const PIECES = path.resolve(import.meta.dirname, "../src/board/pieces");
const PICTURES = path.resolve(import.meta.dirname, "../../extensions/chrome/tests/e2e/pages/website");
const PORT = 5182;
const NOW = new Date("2026-12-21T20:15:00Z");
const TURNING_POINT = "chesscom-020";
const LISTED = { lost: 21, won: 8 };
const FEWEST_MOVES = 18;
const WINS_AFTER = [1, 2, 5, 8, 9, 13, 16, 19];
const BETTER_MOVE = { from: [4.5, 3.5], to: [6.5, 5.5] };
const PATTERNS = 2;
const PATTERNS_WIDTH = 340;
const PATTERNS_PADDING = 20;
const CARD_WIDTH = 360;
const LANGUAGES = [
  { language: "en", locale: "en-GB" },
  { language: "ru", locale: "ru-RU" },
];
const RATINGS = { you: 1790, opponent: 1843 };
const LOSSES = { checkmate: "checkmated", resignation: "resigned", time: "timeout" };

const recorded = readGames().filter(({ recorded: isRecorded }) => isRecorded);
function addressOfGame() {
  const game = toGame({ ...readGames().find(({ id }) => id === TURNING_POINT), ratings: RATINGS });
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

function readPieces() {
  const drawingOf = (name) => readFileSync(path.join(PIECES, name), "utf8");
  return Object.fromEntries(readdirSync(PIECES).map((name) => [path.parse(name).name, drawingOf(name)]));
}

async function takePictures({ language, locale }) {
  const context = await browser.newContext({
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 3,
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
  await page.addStyleTag({
    content: `[class*=label] { visibility: hidden } .card { width: ${CARD_WIDTH}px !important }`,
  });
  const position = page.locator(".game__position .board");
  await save(position, "mistake");
  await page.locator(".card .button:not(.button--main)").first().click();
  const { x, y, width } = await position.boundingBox();
  const click = ([file, rank]) => page.mouse.click(x + (width * file) / 8, y + (width * rank) / 8);
  await click(BETTER_MOVE.from);
  await click(BETTER_MOVE.to);
  await page.locator(".card .mark--good").waitFor();
  await page.mouse.move(0, 0);
  await save(position, "answer");
  await page.addStyleTag({ content: `.card .button:not(.button--main) { display: none !important }` });
  await save(page.locator(".card").first(), "answer-card");

  await page.evaluate(() => localStorage.setItem("players", JSON.stringify({ chesscom: "You" })));
  await page.goto("/games");
  await page.locator(".patterns__cards .pattern").first().waitFor({ timeout: 120_000 });
  await page.locator(".reading-status").waitFor({ state: "detached", timeout: 180_000 });
  await page.addStyleTag({
    content: `
      .patterns { box-sizing: border-box; width: ${PATTERNS_WIDTH}px !important; padding: ${PATTERNS_PADDING}px; background: var(--background) }
      .patterns__heading > :not(h2), .patterns li:nth-child(n + ${PATTERNS + 1}) { display: none !important }
      .patterns ul { grid-auto-flow: row; grid-template-columns: 1fr; width: 100%; margin: 0; padding: 0; overflow: visible }
      .patterns li { grid-area: auto !important }
    `,
  });
  const habits = await page.locator(".patterns").boundingBox();
  const last = await page
    .locator(".patterns li")
    .nth(PATTERNS - 1)
    .boundingBox();
  const height = last.y + last.height + PATTERNS_PADDING - habits.y;
  pictures[`habits-${language}.png`] = await page.screenshot({ clip: { ...habits, height } });
  await context.close();
  return pictures;
}

try {
  const pictures = Object.assign({}, ...(await Promise.all(LANGUAGES.map(takePictures))));
  mkdirSync(PICTURES, { recursive: true });
  for (const [name, picture] of Object.entries(pictures)) writeFileSync(path.join(PICTURES, name), picture);
  writeFileSync(path.join(PICTURES, "pieces.json"), `${JSON.stringify(readPieces(), null, 2)}\n`);
} finally {
  await browser.close();
  await server.close();
}
