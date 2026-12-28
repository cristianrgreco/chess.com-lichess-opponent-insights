// @vitest-environment-options { "url": "https://lichess.org/game/abcd1234" }
import { act, within } from "@testing-library/react";
import { vi } from "vitest";
import { CHROME_AFTER_AN_UPDATE } from "./chrome-after-an-update.js";
import { createStorageArea } from "./chrome-storage.js";
import { loadPage } from "./page-fixtures.js";

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';
const extension = chrome;
const CONNECTED = {
  lichessAccessToken: JSON.stringify({ value: "token", expiresAt: Date.now() + 24 * 60 * 60 * 1000 }),
  preferences: '{"currentTab":"CLOCK"}',
};
const TOO_MANY_REQUESTS = 429;

const finish = (html) =>
  html
    .replace('class="playing fixed-scroll"', "")
    .replace('<main class="round">', '<main class="analyse">')
    .replace('<aside class="round__side">', '<aside class="analyse__side">')
    .replace("(1790)</div>", '(1790)</div><section class="status">Checkmate</section>');

function rebuildAsLichessDoes() {
  const side = document.querySelector(".analyse__side").cloneNode(true);
  document.querySelector("main.analyse").replaceChildren(side);
}

const askBackground = vi.fn(async () => ({}));
const panel = () => document.querySelector(".ca_panel");

let storage;

async function open(modify) {
  vi.resetModules();
  document.body.replaceWith(document.importNode(loadPage("lichess-game.html", modify).body, true));
  await act(async () => {
    await import("@/main.jsx");
  });
}

beforeEach(() => {
  storage = createStorageArea();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("chrome", {
    ...extension,
    runtime: {
      ...extension.runtime,
      id: "extension",
      onMessage: { addListener() {}, removeListener() {} },
      sendMessage: askBackground,
    },
    storage: { sync: storage },
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: 316 }));
});

afterEach(() => vi.useRealTimers());

describe("on Lichess", () => {
  test("renders above the chat", async () => {
    await open();

    expect(document.querySelector(".mchat").previousElementSibling).toContainElement(panel());
  });

  test("renders below the game info when the chat is disabled", async () => {
    await open((html) => html.replace('<section class="mchat">Chat room</section>', ""));

    expect(document.querySelector(".round__side").lastElementChild).toContainElement(panel());
  });

  test("goes away when the player comes back after turning the extension off or removing it", async () => {
    await open();
    expect(panel()).toBeInTheDocument();

    vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    await act(async () => window.dispatchEvent(new Event("focus")));

    await vi.waitFor(() => expect(panel()).not.toBeInTheDocument(), { timeout: 3_000 });
  });

  test.each([
    ["connected", CONNECTED, "tab", { name: "Clock", selected: true }],
    ["not connected", {}, "button", { name: "Connect with Lichess" }],
  ])("shows nothing until it knows that the player is %s", async (_, saved, role, options) => {
    const { promise: ready, resolve: answer } = Promise.withResolvers();
    vi.spyOn(storage, "get").mockImplementation(async (key) => {
      await ready;
      return key in saved ? { [key]: saved[key] } : {};
    });
    await open();
    expect(panel()).not.toBeInTheDocument();

    await act(async () => answer());

    expect(within(panel()).getByRole(role, options)).toBeInTheDocument();
    expect(askBackground).not.toHaveBeenCalled();
  });

  test.each([
    [
      "the game is a variant",
      (html) => html.replace(GAME_SETUP, '3+2 • Rated • <a class="variant-link" href="/variant/chess960">CHESS960</a>'),
    ],
    [
      "the opponent is anonymous",
      (html) => html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a> (1843)', "Anonymous"),
    ],
    ["the page isn't a game", (html) => html.replace('<main class="round">', '<main class="tour">')],
  ])("does nothing when %s", async (_, modify) => {
    Object.assign(storage.items, CONNECTED);
    await open(modify);

    expect(panel()).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  test("keeps the card working when Lichess replaces the side of its analysis page with a copy", async () => {
    vi.useFakeTimers();
    Object.assign(storage.items, CONNECTED);
    fetch.mockResolvedValue(new Response(null, { status: TOO_MANY_REQUESTS }));
    await open(finish);

    await act(async () => rebuildAsLichessDoes());
    await act(async () => vi.runAllTimersAsync());

    expect(document.querySelectorAll(".ca_panel")).toHaveLength(1);
    expect(panel().closest(".analyse__side")).toBeInTheDocument();
    expect(within(panel()).getByRole("link")).toHaveAttribute("href", expect.stringContaining("/lichess/abcd1234"));
  });
});
