import { test as base, chromium, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const EXTENSION_PATH = path.resolve(import.meta.dirname, "..", "..", "dist");
const API_URL = "https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod";

export const LICHESS_GAME_URL = "https://lichess.org/abcd1234";
export const CHESSCOM_GAME_URL = "https://www.chess.com/game/live/123456789";

export const fixture = (...segments) => path.join(import.meta.dirname, ...segments);
export const readJson = (...segments) => JSON.parse(fs.readFileSync(fixture(...segments), "utf8"));

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};

/**
 * In-memory stand-in for the backend API. Tests configure responses and inspect the requests made.
 */
class MockApi {
  userAnalytics = { status: 200, body: {} };
  opponentNotes = {}; // opponent name -> notes
  failOpponentNotesFor = new Set(); // opponent names whose notes fail to load
  requests = [];

  async handle(route) {
    const request = route.request();
    const url = new URL(request.url());

    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }

    this.requests.push({
      method: request.method(),
      path: url.pathname.replace(/^\/prod/, ""),
      params: Object.fromEntries(url.searchParams),
      headers: await request.allHeaders(),
      body: request.postData(),
    });

    if (url.pathname.endsWith("/user-analytics")) {
      const { status, body } = this.userAnalytics;
      return route.fulfill({ status, headers: CORS_HEADERS, json: body });
    }
    if (url.pathname.endsWith("/opponent-notes")) {
      if (request.method() === "POST") {
        const { opponentName, notes } = JSON.parse(request.postData());
        this.opponentNotes[opponentName] = notes;
        return route.fulfill({ status: 200, headers: CORS_HEADERS });
      }
      const opponentName = url.searchParams.get("opponentName");
      if (this.failOpponentNotesFor.has(opponentName)) {
        return route.fulfill({ status: 500, headers: CORS_HEADERS });
      }
      return route.fulfill({ status: 200, headers: CORS_HEADERS, json: { notes: this.opponentNotes[opponentName] } });
    }
    return route.fulfill({ status: 404, headers: CORS_HEADERS });
  }

  requestsTo(pathname, method = "GET") {
    return this.requests.filter((request) => request.path === pathname && request.method === method);
  }
}

export const test = base.extend({
  // Live tests set this to false to use the real, deployed API
  mockApi: [true, { option: true }],

  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    if (!fs.existsSync(path.join(EXTENSION_PATH, "manifest.json"))) {
      throw new Error(`Extension not built: run "npm run build" before the e2e tests`);
    }
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
      viewport: { width: 1280, height: 1000 },
      deviceScaleFactor: 1,
      locale: "en-GB",
      timezoneId: "UTC",
    });
    await use(context);
    await context.close();
  },

  serviceWorker: async ({ context }, use) => {
    const serviceWorker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use(serviceWorker);
  },

  api: async ({ context, mockApi }, use) => {
    const api = new MockApi();
    if (mockApi) {
      await context.route(`${API_URL}/**`, (route) => api.handle(route));
    }
    await use(api);
  },

  // eslint-disable-next-line no-unused-vars -- depends on api so that the API is mocked before the page loads
  page: async ({ context, api }, use) => {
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

/**
 * Serves a variant of one of the fixture game pages, e.g. to remove an element the extension relies on.
 */
export async function routeModifiedPage(page, url, fixturePage, modify) {
  const html = fs.readFileSync(fixture("pages", fixturePage), "utf8");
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

export async function setLichessAccessToken(serviceWorker, value = "test-access-token") {
  await serviceWorker.evaluate(
    (accessToken) => chrome.storage.sync.set({ lichessAccessToken: JSON.stringify(accessToken) }),
    { value, expiresAt: Date.now() + 365 * 24 * 60 * 60 * 1000 },
  );
}

export { expect };
