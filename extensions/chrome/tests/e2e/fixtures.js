import { test as base, chromium, expect } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { siteResponse } from "../support/site-responses.js";

const EXTENSION_PATH = path.resolve(import.meta.dirname, "..", "..", "dist");
const SITE_APIS = [
  "https://lichess.org/api/games/user/**",
  "https://lichess.org/api/user/**",
  "https://api.chess.com/pub/**",
];
const LOOKUPS = [
  [/^https:\/\/lichess\.org\/api\/games\/user\/([^/?]+)/, "lichess"],
  [/^https:\/\/api\.chess\.com\/pub\/player\/([^/]+)\/stats$/, "chesscom"],
];

export const LICHESS_GAME_URL = "https://lichess.org/abcd1234";
export const CHESSCOM_GAME_URL = "https://www.chess.com/game/live/123456789";

export const LIVE_CHESSCOM_GAME_URL = "https://www.chess.com/game/live/189582245626";
export const LIVE_LICHESS_URL = process.env.LICHESS_GAME_URL ?? "https://lichess.org/tv";

export const fixture = (...segments) => path.join(import.meta.dirname, ...segments);
export const readJson = (...segments) => JSON.parse(fs.readFileSync(fixture(...segments), "utf8"));

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization,Content-Type",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
};

class MockSites {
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
    if (request.method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url());
    this.requests.push({ url, headers: await request.allHeaders() });
    await this.#released;

    const { status, body } = this.userAnalytics;
    if (status !== 200) {
      return route.fulfill({ status, headers: CORS_HEADERS, json: body });
    }
    const response = siteResponse(url.href, body);
    return route.fulfill({ status: response.status ?? 200, headers: CORS_HEADERS, ...response });
  }

  lookups() {
    return this.requests.flatMap(({ url, headers }) => {
      const [pattern, platform] = LOOKUPS.find(([lookup]) => lookup.test(url.href)) ?? [];
      if (!pattern) {
        return [];
      }
      const username = decodeURIComponent(url.href.match(pattern)[1]);
      const { perfType: gameType, color: colour } = Object.fromEntries(url.searchParams);
      return [{ platform, username, ...(gameType && { gameType, colour }), headers }];
    });
  }
}

export const test = base.extend({
  mockApi: [true, { option: true }],
  extensionLanguage: ["en", { option: true }],

  extensionPath: async ({ extensionLanguage }, use) => {
    if (!fs.existsSync(path.join(EXTENSION_PATH, "manifest.json"))) {
      throw new Error(`Extension not built: run "npm run build" before the e2e tests`);
    }
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), "extension-"));
    fs.cpSync(EXTENSION_PATH, copy, { recursive: true });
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
    await use(mockApi ? new MockSites() : undefined);
  },

  page: async ({ context, api }, use) => {
    await context.route("https://lichess.org/**", (route) =>
      route.fulfill({ path: fixture("pages", "lichess-game.html"), contentType: "text/html" }),
    );
    await context.route("https://www.chess.com/**", (route) =>
      route.fulfill({ path: fixture("pages", "chesscom-game.html"), contentType: "text/html" }),
    );
    await routeSiteApis(context, api);
    const page = context.pages()[0] ?? (await context.newPage());
    await use(page);
  },
});

function keepOneLanguage(extensionPath, language) {
  const manifestPath = path.join(extensionPath, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, default_locale: language }));

  const locales = path.join(extensionPath, "_locales");
  for (const other of fs.readdirSync(locales).filter((name) => name !== language)) {
    fs.rmSync(path.join(locales, other), { recursive: true });
  }
}

export async function routeSiteApis(context, api) {
  for (const siteApi of SITE_APIS) {
    await context.route(siteApi, (route) => (api ? api.handle(route) : route.continue()));
  }
}

export async function routeModifiedPage(page, url, fixturePage, modify) {
  const html = fs.readFileSync(fixture("pages", fixturePage), "utf8");
  const modified = modify(html);
  if (modified === html) {
    throw new Error("Page modification had no effect");
  }
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: modified }));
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

export const fact = (panel, label) => panel.locator(".ca_facts__fact", { hasText: label }).locator("dd");

export { expect };
