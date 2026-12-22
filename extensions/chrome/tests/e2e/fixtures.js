import { test as base, chromium, expect } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readChesscomEnd, toLichessExport, writeChesscomModal, writeChesscomMoves } from "../finished-games.js";

const EXTENSION_FOLDER = path.resolve(import.meta.dirname, "..", "..");
export const FONTS_FOLDER = path.join(EXTENSION_FOLDER, "node_modules", "@fontsource-variable");
export const HEADLINE_FONT = path.join(FONTS_FOLDER, "archivo", "files", "archivo-latin-wdth-normal.woff2");
const API_URL = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

export const LICHESS_GAME_URL = "https://lichess.org/game/abcd1234";
export const CHESSCOM_GAME_URL = "https://www.chess.com/game/live/123456789";

export const LIVE_CHESSCOM_GAME_URL = "https://www.chess.com/game/live/189582245626";
export const LIVE_LICHESS_URL = process.env.LICHESS_GAME_URL ?? "https://lichess.org/tv";

export const fixture = (...segments) => path.join(import.meta.dirname, ...segments);
export const readJson = (...segments) => JSON.parse(fs.readFileSync(fixture(...segments), "utf8"));

export const readPage = (name) => fs.readFileSync(fixture("pages", name), "utf8");

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
};

class MockApi {
  userAnalytics = { status: 200, body: {} };
  requests = [];
  #released = Promise.resolve();

  hold() {
    const { promise, resolve } = Promise.withResolvers();
    this.#released = promise;
    return resolve;
  }

  async handle(route) {
    const request = route.request();
    const url = new URL(request.url());

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }

    this.requests.push({
      path: url.pathname.replace(/^\/prod/, ""),
      params: Object.fromEntries(url.searchParams),
      headers: await request.allHeaders(),
    });

    if (url.pathname.endsWith("/user-analytics")) {
      await this.#released;
      const { status, body } = this.userAnalytics;
      return route.fulfill({ status, headers: CORS_HEADERS, json: body });
    }
    return route.fulfill({ status: 404, headers: CORS_HEADERS });
  }

  requestsTo(pathname) {
    return this.requests.filter((request) => request.path === pathname);
  }
}

export const test = base.extend({
  mockApi: [true, { option: true }],
  extensionLanguage: ["en", { option: true }],

  extensionPath: async ({ extensionLanguage }, use) => {
    const build = path.join(EXTENSION_FOLDER, "dist");
    if (!fs.existsSync(path.join(build, "manifest.json"))) {
      throw new Error('dist is missing: run "npm run build" before the e2e tests');
    }
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), "extension-"));
    fs.cpSync(build, copy, { recursive: true });
    keepOneLanguage(copy, extensionLanguage);
    await use(copy);
    fs.rmSync(copy, { recursive: true });
  },

  context: async ({ viewport, deviceScaleFactor, locale, timezoneId, extensionPath }, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
      viewport,
      deviceScaleFactor,
      locale,
      timezoneId,
    });
    await use(context);
    await context.close();
  },

  serviceWorker: async ({ context }, use) => {
    const serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use(serviceWorker);
  },

  api: async ({ mockApi }, use) => {
    await use(mockApi ? new MockApi() : undefined);
  },

  page: async ({ context, api }, use) => {
    if (api) {
      await context.route(`${API_URL}/**`, (route) => api.handle(route));
    }
    await context.route("https://lichess.org/**", (route) =>
      route.fulfill({ path: fixture("pages", "lichess-game.html"), contentType: "text/html" }),
    );
    await context.route("https://www.chess.com/**", (route) =>
      route.fulfill({ path: fixture("pages", "chesscom-game.html"), contentType: "text/html" }),
    );
    const page = context.pages()[0] ?? (await context.newPage());
    await use(page);
  },
});

export async function answerAnalysisWith(serviceWorker, card) {
  await serviceWorker.evaluate((answer) => {
    chrome.offscreen.hasDocument = async () => false;
    chrome.offscreen.createDocument = async () => {};
    chrome.offscreen.closeDocument = async () => {};
    chrome.runtime.sendMessage = async () => answer;
  }, card);
}

export const LICHESS_EXPORT_URL = /^https:\/\/lichess\.org\/game\/export\//;

const SWAPPED_PLAYERS = { "player white": "player black", "player black": "player white" };

export async function openLichessGame(page, { side }, modify = (html) => html) {
  const putOnSide = (html) =>
    side === "white" ? html.replace(/player (?:white|black)/g, (player) => SWAPPED_PLAYERS[player]) : html;
  await page.route(LICHESS_GAME_URL, (route) =>
    route.fulfill({ contentType: "text/html", body: modify(putOnSide(readPage("lichess-game.html"))) }),
  );
  await page.goto(LICHESS_GAME_URL);
}

export async function reopenLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await openLichessGame(page, game, (html) =>
    html
      .replace('class="playing fixed-scroll"', "")
      .replace(/<\/section>/, '<section class="status">Checkmate • White is victorious</section></section>'),
  );
  await finishLichessGame(page, game);
}

export async function openFinishedLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await openLichessGame(page, game, (html) =>
    html
      .replace('class="playing fixed-scroll"', "")
      .replace(".round__side {", ".analyse__side {")
      .replace('<main class="round">', '<main class="analyse">')
      .replace('<aside class="round__side">', '<aside class="analyse__side">')
      .replace(/<\/section>/, '<section class="status">Checkmate • White is victorious</section></section>'),
  );
}

export async function finishLichessGame(page, game) {
  await page.route(LICHESS_EXPORT_URL, (route) => route.fulfill({ json: toLichessExport(game) }));
  await page
    .locator("main.round")
    .evaluate((round) =>
      round.insertAdjacentHTML(
        "beforeend",
        '<div class="rmoves"><div class="moves"><div class="result-wrap"><p class="result">½-½</p><p class="status">Game over</p></div></div></div>',
      ),
    );
}

export async function finishChesscomGame(page, game) {
  const end = readChesscomEnd(game);
  await page.evaluate(
    ({ moves, modal, clocks, side }) => {
      const setClock = (place, colour) => {
        const clock = document.querySelector(`.clock-${place}`);
        clock.classList.remove("clock-white", "clock-black");
        clock.classList.add(`clock-${colour}`);
        clock.textContent = clocks[colour];
      };
      setClock("bottom", side);
      setClock("top", side === "white" ? "black" : "white");
      document.querySelector(".resign-button-component")?.remove();
      document.querySelector(".board-layout-sidebar").insertAdjacentHTML("beforeend", moves);
      document.body.insertAdjacentHTML("beforeend", modal);
    },
    { ...end, moves: writeChesscomMoves(end), modal: writeChesscomModal(end) },
  );
}

function keepOneLanguage(extensionPath, language) {
  const manifestPath = path.join(extensionPath, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, default_locale: language }));

  const locales = path.join(extensionPath, "_locales");
  for (const other of fs.readdirSync(locales).filter((name) => name !== language)) {
    fs.rmSync(path.join(locales, other), { recursive: true });
  }
}

export async function routeModifiedPage(page, url, fixturePage, modify) {
  const html = readPage(fixturePage);
  const modified = modify(html);
  if (modified === html) {
    throw new Error("Page modification had no effect");
  }
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: modified }));
}

export async function getLichessAccessToken(serviceWorker) {
  const { lichessAccessToken } = await serviceWorker.evaluate(() => chrome.storage.sync.get("lichessAccessToken"));
  return lichessAccessToken ? JSON.parse(lichessAccessToken).value : undefined;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function setLichessAccessToken(serviceWorker, value = "test-access-token", expiresInMs = 365 * DAY_MS) {
  await serviceWorker.evaluate(
    (accessToken) => chrome.storage.sync.set({ lichessAccessToken: JSON.stringify(accessToken) }),
    { value, expiresAt: Date.now() + expiresInMs },
  );
}

export function turnSpectatorIntoPlayer() {
  document.addEventListener("DOMContentLoaded", () => {
    if (!document.querySelector(".round__side")) {
      return;
    }
    document.body.classList.add("playing");
    if (!document.querySelector("#user_tag")) {
      document.body.insertAdjacentHTML("afterbegin", '<a id="user_tag" href="/@/Spectator" hidden>Spectator</a>');
    }
  });
}

export async function setPreferences(serviceWorker, preferences) {
  await serviceWorker.evaluate((saved) => chrome.storage.sync.set({ preferences: JSON.stringify(saved) }), preferences);
}

export async function setRatingRequest(serviceWorker, ratingRequest) {
  await serviceWorker.evaluate((saved) => chrome.storage.sync.set({ ratingRequest: saved }), ratingRequest);
}

export async function answerLichessSignIn(serviceWorker, { approve }) {
  await serviceWorker.evaluate((isApproved) => {
    chrome.identity.launchWebAuthFlow = async ({ url }) => {
      if (!isApproved) {
        throw new Error("The user did not approve access.");
      }
      const request = new URL(url).searchParams;
      return `${request.get("redirect_uri")}?code=auth-code&state=${request.get("state")}`;
    };
    self.fetch = async () => Response.json({ access_token: "new-access-token", expires_in: 31_536_000 });
  }, approve);
}

export async function stopBackgroundWorker(page) {
  const session = await page.context().newCDPSession(page);
  const stopped = new Promise((resolve) =>
    session.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
      if (versions.some(({ runningStatus }) => runningStatus === "stopped")) resolve();
    }),
  );
  await session.send("ServiceWorker.enable");
  await session.send("ServiceWorker.stopAllWorkers");
  await stopped;
  return session;
}

export async function restartBackgroundWorker(page, serviceWorker) {
  const session = await stopBackgroundWorker(page);
  await session.send("ServiceWorker.startWorker", { scopeURL: new URL("/", serviceWorker.url()).href });
}

export async function lowestTextContrast(page, selector) {
  const texts = await page.evaluate((root) => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const toRgba = (colour) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data);
    };
    return Array.from(document.querySelectorAll(`${root} *`))
      .filter((element) => Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.data.trim()))
      .map((element) => {
        let surface = element;
        while (surface.parentElement && toRgba(getComputedStyle(surface).backgroundColor)[3] < 255) {
          surface = surface.parentElement;
        }
        return {
          colour: toRgba(getComputedStyle(element).color),
          surface: toRgba(getComputedStyle(surface).backgroundColor),
        };
      });
  }, selector);
  return Math.min(...texts.map(({ colour, surface }) => contrast(colour, surface)));
}

function contrast([r, g, b, alpha], surface) {
  const opacity = alpha / 255;
  const text = [r, g, b].map((channel, i) => channel * opacity + surface[i] * (1 - opacity));
  const [darker, lighter] = [luminance(text), luminance(surface)].sort((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(colour) {
  const [r, g, b] = colour.slice(0, 3).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const loadedPanel = (page, site) => page.locator(`.ca_${site}:has(.ca_facts dd:not(:empty))`);

export async function textPositions(panel) {
  const positions = await panel.evaluate((root) =>
    Array.from(root.querySelectorAll(":not([role='status'] *)"))
      .filter((element) => Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.data.trim()))
      .map((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const { x, y } = range.getBoundingClientRect();
        return [element.textContent, [x, y].map(Math.round)];
      }),
  );
  return Object.fromEntries(positions);
}

const WIDTH_OF_REAL_NUMBERS = 1;

export function expectNothingMoved(before, after) {
  expect(after).toMatchObject(Object.fromEntries(Object.keys(before).map((text) => [text, expect.any(Array)])));
  for (const [text, [x, y]] of Object.entries(before)) {
    const [newX, newY] = after[text];
    expect(Math.abs(newX - x), `"${text}" moved sideways`).toBeLessThanOrEqual(WIDTH_OF_REAL_NUMBERS);
    expect(newY, `"${text}" moved up or down`).toEqual(y);
  }
}

export async function pauseAnimations(page) {
  const style = await page.addStyleTag({ content: ".ca_panel * { animation-play-state: paused !important }" });
  return () => style.evaluate((element) => element.remove());
}

export const runningAnimations = (page, name) =>
  page.evaluate(
    (prefix) => document.getAnimations().filter(({ animationName }) => animationName?.startsWith(prefix)).length,
    name,
  );

export const fact = (panel, label) => panel.locator(".ca_facts__fact", { hasText: label }).locator("dd");

export { expect };
