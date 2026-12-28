import { test as base, chromium, expect } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setBoard } from "./chesscom-board.js";

const EXTENSION_FOLDER = path.resolve(import.meta.dirname, "..", "..");
export const FONTS_FOLDER = path.join(EXTENSION_FOLDER, "node_modules", "@fontsource-variable");
export const HEADLINE_FONT = path.join(FONTS_FOLDER, "archivo", "files", "archivo-latin-wdth-normal.woff2");
const API_URL = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

const { OLDER_CHROMIUM } = process.env;
const BROWSER = OLDER_CHROMIUM ? { executablePath: OLDER_CHROMIUM, headless: false } : { channel: "chromium" };

export const LICHESS_GAME_URL = "https://lichess.org/game/abcd1234";
export const CHESSCOM_GAME_URL = "https://www.chess.com/game/live/123456789";

export const LIVE_CHESSCOM_GAME_URL = "https://www.chess.com/game/live/189582245626";
export const LIVE_LICHESS_URL = process.env.LICHESS_GAME_URL ?? "https://lichess.org/tv";
export const FINISHED_LICHESS_URL = "https://lichess.org/q7ZvsdUF";

export const fixture = (...segments) => path.join(import.meta.dirname, ...segments);
export const readJson = (...segments) => JSON.parse(fs.readFileSync(fixture(...segments), "utf8"));

const withBoard = (html, players) =>
  html.replace("</body>", () => `<script>(${setBoard})(${JSON.stringify(players)});</script></body>`);

const CHESSCOM_PLAYERS = {
  "chesscom-game.html": { white: "OpponentName", black: "MyUser" },
  "chesscom-showcase.html": { white: "YourOpponent", black: "You", username: "You" },
};

export function readPage(name) {
  const html = fs.readFileSync(fixture("pages", name), "utf8");
  return CHESSCOM_PLAYERS[name] ? withBoard(html, CHESSCOM_PLAYERS[name]) : html;
}

export const giveOpponentBlack = (html) => html.replace(/"white":"(\w+)","black":"(\w+)"/, '"white":"$2","black":"$1"');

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
  extensionBuild: [path.join(EXTENSION_FOLDER, "dist"), { option: true }],

  extensionPath: async ({ extensionLanguage, extensionBuild }, use) => {
    if (!fs.existsSync(path.join(extensionBuild, "manifest.json"))) {
      throw new Error('dist is missing: run "npm run build" before the e2e tests');
    }
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), "extension-"));
    fs.cpSync(extensionBuild, copy, { recursive: true });
    keepOneLanguage(copy, extensionLanguage);
    await use(copy);
    fs.rmSync(copy, { recursive: true });
  },

  context: async ({ viewport, deviceScaleFactor, locale, timezoneId, extensionPath, api }, use) => {
    const context = await chromium.launchPersistentContext("", {
      ...BROWSER,
      args: [
        ...(OLDER_CHROMIUM ? ["--headless=new"] : []),
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
      viewport,
      deviceScaleFactor,
      locale,
      timezoneId,
    });
    if (api) {
      await context.route(`${API_URL}/**`, (route) => api.handle(route));
    }
    await use(context);
    await context.close();
  },

  serviceWorker: async ({ context }, use) => {
    const serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await untilStarted(serviceWorker);
    await use(serviceWorker);
  },

  api: async ({ mockApi }, use) => {
    await use(mockApi ? new MockApi() : undefined);
  },

  page: async ({ context }, use) => {
    await context.route("https://lichess.org/**", (route) =>
      route.fulfill({ path: fixture("pages", "lichess-game.html"), contentType: "text/html" }),
    );
    await context.route("https://www.chess.com/**", (route) =>
      route.fulfill({ body: readPage("chesscom-game.html"), contentType: "text/html" }),
    );
    const page = context.pages()[0] ?? (await context.newPage());
    await use(page);
  },
});

const untilStarted = (serviceWorker) =>
  expect.poll(() => serviceWorker.evaluate(() => Boolean(globalThis.chrome?.identity))).toBe(true);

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

export function turnVisitorIntoPlayerOfFinishedGame() {
  document.addEventListener("DOMContentLoaded", () => {
    const player = document.querySelector(".analyse__side .game__meta .player .user-link");
    if (!player) return;
    const name = player.getAttribute("href").split("/").pop();
    document.body.insertAdjacentHTML("afterbegin", `<a id="user_tag" href="/@/${name}" hidden>${name}</a>`);
  });
}

export async function setRatingRequest(serviceWorker, ratingRequest) {
  await serviceWorker.evaluate((saved) => chrome.storage.sync.set({ ratingRequest: saved }), ratingRequest);
}

export async function answerLichessSignIn(serviceWorker, { approve }) {
  await untilStarted(serviceWorker);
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

async function changeOnExtensionsPage(context, change) {
  const extensions = await context.newPage();
  await extensions.goto("chrome://extensions");
  await extensions.evaluate(change);
  await extensions.close();
}

export const updateExtension = (context) =>
  changeOnExtensionsPage(context, async () => {
    await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
    const [{ id }] = await chrome.developerPrivate.getExtensionsInfo();
    await chrome.developerPrivate.reload(id);
  });

export const turnOffExtension = (context) =>
  changeOnExtensionsPage(context, async () => {
    const [{ id }] = await chrome.developerPrivate.getExtensionsInfo();
    await chrome.management.setEnabled(id, false);
  });

export const loadedPanel = (page, site) => page.locator(`.ca_${site}:has(.ca_facts dd:not(:empty))`);

export const fact = (panel, label) => panel.locator(".ca_facts__fact", { hasText: label }).locator("dd");

export { expect };
