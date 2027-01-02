import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { analyseGame } from "../../../insights/src/analysis.js";
import { packAnswers } from "../../../insights/src/answers.js";
import { encodeGame } from "../../../insights/src/handoff.js";
import {
  recordedEngine,
  recordedGame,
} from "../../../insights/tests/support/recorded-analysis.js";
import { chromium } from "../../../site/node_modules/@playwright/test/index.mjs";
import { receiveReport } from "../../../site/server/receive-report.js";
import { createRememberingEngine } from "../../../site/src/engine/remembering-engine.js";

const SITE = path.resolve(import.meta.dirname, "../../../site");
const SCRATCH = mkdtempSync(
  path.join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), "leave-page-"),
);
const DIST = path.join(SCRATCH, "dist");
const TYPES = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};
const SEEN = ["analysis", "answer", "return", "refused", "error"];
const DEVICE = [
  "browser",
  "system",
  "cores",
  "memory",
  "isPhone",
  "isAutomated",
  "build",
];
const NO_SITES = "MAP *.chess.com 127.0.0.1:9, MAP lichess.org 127.0.0.1:9";
const TITLE = "document.querySelector('h1')?.textContent ?? ''";
const IS_READING = `/^Reading/.test(${TITLE})`;
const IS_EXPLAINED = `Boolean(document.querySelector('.card h2')) && !${IS_READING}`;
const IS_READ = `${IS_EXPLAINED} && !/Working out why|Checking the other moves/.test(document.body.innerText)`;

const IS_CHECKING = `/^Checking/.test(document.querySelector('.card h2').textContent)`;

async function play(game, ...squares) {
  for (const square of squares) {
    const button = `.game__position [aria-label^="${square}"]`;
    await game.run(`document.querySelector('${button}').click()`);
  }
  await game.until(IS_CHECKING);
}

const logged = [];
const write = process.stdout.write.bind(process.stdout);
process.stdout.write = (text, ...rest) => {
  if (!String(text).startsWith('{"')) return write(text, ...rest);
  const line = JSON.parse(text);
  if (SEEN.includes(line.event)) logged.push(line);
  return true;
};

async function makeLinks() {
  const game = recordedGame("chesscom-031");
  const engine = createRememberingEngine(recordedEngine(game));
  await analyseGame(game, engine, { onlyTheStory: true });
  const plain = `/chesscom/${game.id}#${encodeGame(game)}`;
  const card = `${plain}&card=stockfish&from=card&move=26`;
  return {
    plain,
    card,
    answered: `${card}&answers=${packAnswers(game, engine.answers)}`,
  };
}

async function takeReport(request, response) {
  const parts = await Array.fromAsync(request);
  const { statusCode } = await receiveReport({
    body: Buffer.concat(parts).toString(),
  });
  response.writeHead(statusCode).end();
}

async function sendFile({ url }, response) {
  const { pathname } = new URL(url, "http://localhost");
  const file = path.extname(pathname) ? pathname : "/index.html";
  const data = await readFile(path.join(DIST, file)).catch(() => null);
  const type = TYPES[path.extname(file)] ?? "application/octet-stream";
  response.writeHead(data ? 200 : 404, { "Content-Type": type }).end(data);
}

async function serve() {
  const server = createServer((request, response) =>
    request.url === "/report"
      ? takeReport(request, response)
      : sendFile(request, response),
  );
  await new Promise((resolve) => server.listen(0, resolve));
  return server;
}

async function openBrowser() {
  const profile = mkdtempSync(path.join(SCRATCH, "profile-"));
  const browser = spawn(
    chromium.executablePath(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      "--disable-blink-features=AutomationControlled",
      `--user-data-dir=${profile}`,
      `--host-resolver-rules=${NO_SITES}`,
      "--lang=en-GB",
      "--no-first-run",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let output = "";
  const address = await new Promise((resolve) => {
    browser.stderr.on("data", (data) => {
      output += data;
      const [found] = output.match(/ws:\/\/\S+/) ?? [];
      if (found) resolve(found);
    });
  });
  const socket = new WebSocket(address);
  await new Promise((resolve) => socket.addEventListener("open", resolve));
  const waiting = new Map();
  socket.addEventListener("message", ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    waiting.get(id)?.(result ?? error);
    waiting.delete(id);
  });
  let calls = 0;
  const call = (method, params = {}, sessionId = undefined) =>
    new Promise((resolve) => {
      calls += 1;
      waiting.set(calls, resolve);
      socket.send(JSON.stringify({ id: calls, method, params, sessionId }));
    });

  async function openTab(url) {
    const { targetId } = await call("Target.createTarget", {
      url: "about:blank",
    });
    const { sessionId } = await call("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const show = () => call("Target.activateTarget", { targetId });
    const send = (method, params) => call(method, params, sessionId);
    const run = async (expression) =>
      (await send("Runtime.evaluate", { expression })).result?.value;
    async function until(expression) {
      const end = Date.now() + 20_000;
      while (Date.now() < end) {
        if (await run(expression)) return;
        await wait(20);
      }
      throw new Error(`Never true: ${expression}`);
    }
    await send("Page.enable");
    await show();
    await send("Page.navigate", { url });
    return { show, send, run, until };
  }
  const quit = async () => {
    const isClosed = new Promise((resolve) => browser.once("exit", resolve));
    socket.close();
    browser.kill();
    await isClosed;
  };
  return { openTab, quit };
}

const CASES = {
  "another tab before the story, and back, twice": async ({
    openTab,
    site,
    links,
  }) => {
    const other = await openTab("about:blank");
    const game = await openTab(site + links.card);
    await game.until(IS_READING);
    for (const away of [2500, 100]) {
      await other.show();
      await wait(away);
      await game.show();
    }
    await game.until(IS_READ);
  },
  "another tab after the story, and back": async ({ openTab, site, links }) => {
    const other = await openTab("about:blank");
    const game = await openTab(site + links.card);
    await game.until(IS_EXPLAINED);
    await other.show();
    await wait(1200);
    await game.show();
    await game.until(IS_READ);
  },
  "another tab for good": async ({ openTab, site, links }) => {
    const other = await openTab("about:blank");
    const game = await openTab(site + links.plain);
    await game.until(IS_READING);
    await other.show();
  },
  "the tab is closed": async ({ openTab, site, links }) => {
    const game = await openTab(site + links.plain);
    await game.until(IS_READING);
    await game.send("Page.close");
  },
  "the page is loaded again, twice": async ({ openTab, site, links }) => {
    const game = await openTab(site + links.card);
    await game.until(IS_READING);
    for (let reloads = 0; reloads < 2; reloads++) {
      await wait(400);
      const opened = await game.run("performance.timeOrigin");
      await game.send("Page.reload");
      await game.until(`performance.timeOrigin !== ${opened} && ${IS_READING}`);
    }
    await game.until(IS_READ);
  },
  "another website, and back": async ({ openTab, site, links }) => {
    const game = await openTab(site + links.card);
    await game.until(IS_READING);
    await game.send("Page.navigate", {
      url: site.replace("localhost", "127.0.0.1"),
    });
    await wait(1200);
    await game.run("history.back()");
    await wait(300);
    await game.until(IS_READ);
  },
  "another page of ours": async ({ openTab, site, links }) => {
    const game = await openTab(site + links.card);
    await game.until(IS_READING);
    await game.run("document.querySelector('a[href=\"/privacy\"]').click()");
  },
  "to the end, and another tab after it": async ({ openTab, site, links }) => {
    const other = await openTab("about:blank");
    const game = await openTab(site + links.answered);
    await game.until(IS_READ);
    await wait(500);
    await other.show();
    await wait(300);
    await game.show();
  },
  "another tab while a move is checked, and back": async ({
    openTab,
    site,
    links,
  }) => {
    const other = await openTab("about:blank");
    const game = await openTab(site + links.answered);
    await game.until(IS_READ);
    await play(game, "a4", "a7");
    await other.show();
    await wait(1200);
    await game.show();
    await game.until(`!${IS_CHECKING}`);
  },
  "two moves, and the tab is closed during the second": async ({
    openTab,
    site,
    links,
  }) => {
    const game = await openTab(site + links.answered);
    await game.until(IS_READ);
    await play(game, "a4", "a7");
    await game.until(`!${IS_CHECKING}`);
    await play(game, "b8", "a7");
    await game.send("Page.close");
  },
};

async function report(name, leave, places) {
  const browser = await openBrowser();
  try {
    await leave({ ...browser, ...places });
    await wait(800);
  } finally {
    await browser.quit();
  }
  console.log(`\n${name}`);
  for (const line of logged.splice(0)) {
    const told = Object.entries(line).filter(
      ([field]) => !DEVICE.includes(field) && field !== "event",
    );
    console.log(
      `  ${line.event}: ${told.map(([field, value]) => `${field} ${value}`).join(", ")}`,
    );
  }
}

const server = await serve();
try {
  execFileSync(
    "npx",
    ["vite", "build", "--outDir", DIST, "--logLevel", "error"],
    { cwd: SITE, stdio: "inherit" },
  );
  const places = {
    site: `http://localhost:${server.address().port}`,
    links: await makeLinks(),
  };
  const [only = ""] = process.argv.slice(2);
  for (const [name, leave] of Object.entries(CASES))
    if (name.includes(only)) await report(name, leave, places);
} finally {
  server.close();
  server.closeAllConnections();
  rmSync(SCRATCH, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
