import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "../../../site/node_modules/@playwright/test/index.mjs";
import {
  BEHIND_ON_THE_CLOCK,
  everythingRead,
  LISTED,
  rememberPlayer,
  showChesscomGames,
  WORSE_AFTER_THE_OPENING,
} from "../../../site/tests/e2e/player-games.js";
import { replayEngine } from "../../../site/tests/e2e/recorded-engine.js";
import {
  buildVersion,
  commitOf,
  serveWebsite,
} from "../show-before-after/build-version.mjs";

const FOUR_KINDS = [
  "chesscom-031",
  "chesscom-033",
  "chesscom-014",
  "chesscom-003",
  "chesscom-022",
  "chesscom-071",
  "chesscom-030",
  "chesscom-011",
];
const HAS_REPLAYED = "four kinds of mistakes, replayed before";
const ONLY_DRAWS = "only draws, worse after the opening";
const PLAYERS = {
  "only wins": ["chesscom-001", "chesscom-002", "chesscom-004"],
  "two lost games": ["chesscom-031", "chesscom-047"],
  "three different mistakes": [
    "chesscom-001",
    "chesscom-031",
    "chesscom-002",
    "chesscom-014",
    "chesscom-022",
  ],
  "one lost game, nothing to replay": ["chesscom-047"],
  "nothing to replay": ["chesscom-073", "chesscom-099", "chesscom-047"],
  "two kinds of mistakes": [
    ...LISTED.slice(0, 5),
    "chesscom-061",
    "chesscom-000",
  ],
  "three kinds of mistakes": [
    ...LISTED,
    "chesscom-061",
    "chesscom-000",
    "chesscom-033",
  ],
  "four kinds of mistakes": FOUR_KINDS,
  "behind on the clock": BEHIND_ON_THE_CLOCK,
  "worse after the opening": WORSE_AFTER_THE_OPENING,
  [HAS_REPLAYED]: FOUR_KINDS,
  [ONLY_DRAWS]: WORSE_AFTER_THE_OPENING,
};
const WIDTHS = [320, 360, 390, 600, 768, 960, 1024, 1150, 1280, 1520];
const LOOKS = {
  en: { locale: "en-GB", widths: WIDTHS },
  ru: { locale: "ru-RU", widths: WIDTHS },
  "ru in a wide font": {
    locale: "ru-RU",
    widths: [390, 1280],
    font: "Verdana",
  },
  "en in large text": {
    locale: "en-GB",
    widths: [390, 1280],
    textSize: "150%",
  },
  "ru in large text": {
    locale: "ru-RU",
    widths: [320, 390],
    textSize: "125%",
  },
};
const FIRST_PORT = 5230;
const MOST_THAT_NOBODY_SEES = 2;
const SETTLES_AFTER_MS = 600;

const { values: options } = parseArgs({
  options: {
    side: { type: "string", multiple: true },
    pages: { type: "string", default: "9" },
  },
});
const refs = options.side ?? ["origin/main", ""];
const folder = mkdtempSync(
  path.join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), "find-jumps-"),
);
const browser = await chromium.launch();

const versions = await Promise.all(
  refs.map((ref, i) =>
    buildVersion({
      ref: ref && commitOf(ref),
      products: ["website"],
      folder: path.join(folder, `${i}`),
    }),
  ),
);
for (const [i, version] of versions.entries()) {
  const server = await serveWebsite(version, FIRST_PORT + i);
  report(
    refs[i] || "this worktree",
    await watchEveryone(`http://localhost:${server.port}`),
  );
  await server.stop();
}
await browser.close();
rmSync(folder, { recursive: true, force: true });
process.exit(0);

async function watchEveryone(address) {
  const waiting = Object.keys(PLAYERS).flatMap((player) =>
    Object.entries(LOOKS).flatMap(([look, { widths }]) =>
      widths.map((width) => ({ player, look, width })),
    ),
  );
  const seen = [];
  await Promise.all(
    Array.from({ length: Number(options.pages) }, async () => {
      while (waiting.length > 0) {
        const visit = waiting.shift();
        const result = await watch(address, visit).catch(() =>
          watch(address, visit).catch(() => null),
        );
        if (result) seen.push({ ...visit, ...result });
        else console.log(`Not measured: ${Object.values(visit).join(", ")}`);
      }
    }),
  );
  return seen;
}

async function watch(address, { player, look, width }) {
  const { locale, font, textSize } = LOOKS[look];
  const context = await browser.newContext({
    baseURL: address,
    locale,
    viewport: { width, height: 800 },
  });
  await replayEngine(context);
  const page = await context.newPage();
  await page.addInitScript(logFirstRow, { font, textSize });
  if (player === HAS_REPLAYED) await page.addInitScript(rememberReplays);
  await rememberPlayer(page);
  await showChesscomGames(page, PLAYERS[player], {
    isDrawn: player === ONLY_DRAWS,
  });
  const readTops = async () => {
    await everythingRead(page);
    await page.waitForTimeout(SETTLES_AFTER_MS);
    return page.evaluate(() => window.tops);
  };
  await page.goto("/games");
  const opened = await readTops();
  await page.reload();
  const reloaded = await readTops();
  await context.close();
  return { opened, reloaded };
}

function rememberReplays() {
  const replays = {};
  for (let id = 1; id <= 20; id++)
    for (let ply = 0; ply < 200; ply++)
      for (const side of ["white", "black"])
        replays[`chesscom/${id}/${side}/${ply}`] = { day: 0, result: "shown" };
  localStorage.setItem("practised", JSON.stringify(replays));
}

function logFirstRow({ font, textSize }) {
  window.tops = { outline: [], list: [] };
  const look = () => {
    if (font) document.documentElement.style.fontFamily = font;
    if (textSize) document.documentElement.style.fontSize = textSize;
    const row = document.querySelector(".game-row");
    if (row) {
      const tops = row.matches("a") ? window.tops.list : window.tops.outline;
      const top = Math.round(row.getBoundingClientRect().top + scrollY);
      if (tops.at(-1) !== top) tops.push(top);
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

function report(side, seen) {
  console.log(`\n${side}`);
  const jumps = {
    "when its games replace the outline": ({ opened: { outline, list } }) =>
      outline.length > 0 && list[0] - outline.at(-1),
    "while the games are read": ({ opened: { list } }) => farthest(list),
    "after a reload": ({ reloaded: { list } }) => farthest(list),
  };
  for (const [moment, jumpOf] of Object.entries(jumps)) {
    const moved = seen.filter(
      (visit) => Math.abs(jumpOf(visit)) > MOST_THAT_NOBODY_SEES,
    );
    console.log(
      `  The first game moves ${moment}: ${moved.length} of ${seen.length} visits`,
    );
    const byPlayer = Map.groupBy(
      moved,
      ({ player, look }) => `${player}, ${look}`,
    );
    for (const [name, visits] of byPlayer) {
      const widths = visits.toSorted((a, b) => a.width - b.width);
      console.log(
        `    ${name}: ${widths.map((visit) => `${signed(jumpOf(visit))} at ${visit.width}`).join(", ")}`,
      );
    }
  }
}

function farthest(tops) {
  const moves = tops.map((top) => top - tops[0]);
  return moves.toSorted((a, b) => Math.abs(b) - Math.abs(a))[0];
}

function signed(px) {
  return px > 0 ? `+${px}` : `${px}`;
}
