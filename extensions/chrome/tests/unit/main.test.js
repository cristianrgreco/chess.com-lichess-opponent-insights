// @vitest-environment-options { "url": "https://lichess.org/game/abcd1234" }
import { act, within } from "@testing-library/react";
import { vi } from "vitest";
import { CHROME_AFTER_AN_UPDATE } from "./chrome-after-an-update.js";
import { createStorageArea } from "./chrome-storage.js";
import { createEvent } from "./chrome-event.js";
import { finishedGame, toLichessExport } from "../finished-games.js";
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
  const { head, body } = loadPage("lichess-game.html", modify);
  document.head.replaceWith(document.importNode(head, true));
  document.body.replaceWith(document.importNode(body, true));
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

  describe("when a finished game is opened again", () => {
    const CARD = {
      words: { title: "It came down to move 35", text: "35…Re5 let them checkmate you.", button: "See move 35" },
      position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
      side: "black",
      address: "https://chessgameinsights.com/lichess/abcd1234#side=black",
    };
    const reopen = (moves) => (html) =>
      html
        .replace("</head>", `<meta property="og:description" content="White won after ${moves} moves." /></head>`)
        .replace('class="playing fixed-scroll"', "")
        .replace("(1790)</div>", '(1790)</div><section class="status">Checkmate</section>');
    const tabs = () => within(panel()).getAllByRole("tab");
    const openTab = () => within(panel()).getByRole("tab", { selected: true }).textContent;
    const title = () => panel().querySelector(".ca_postgame h2").textContent;
    const askedForTheGame = () => fetch.mock.calls.filter(([address]) => String(address).includes("/game/export/"));

    beforeEach(() => {
      askBackground.mockReset();
      Object.assign(storage.items, CONNECTED);
      chrome.storage.session = createStorageArea({
        keptCards: [{ key: "lichess abcd1234 black en e2e4 e7e5", card: CARD }],
      });
    });

    test.each([["34"], ["5"]])("starts with its card, without asking for it again, after %s moves", async (moves) => {
      await open(reopen(moves));

      expect(openTab()).toEqual("Review");
      expect(title()).toEqual("It came down to move 35");
      expect(askedForTheGame()).toEqual([]);
      expect(askBackground).not.toHaveBeenCalled();
    });

    describe("with a board that it doesn't know", () => {
      const usualGetComputedStyle = getComputedStyle;
      const decode = vi.fn(() => new Promise(() => {}));

      beforeEach(() => {
        decode.mockClear();
        vi.stubGlobal(
          "Image",
          class {
            decode = decode;
          },
        );
        vi.stubGlobal("getComputedStyle", (element, layer) =>
          layer === "::before"
            ? { backgroundImage: 'url("https://assets.example/new-board.png")' }
            : usualGetComputedStyle(element, layer),
        );
      });

      afterEach(() => vi.stubGlobal("getComputedStyle", usualGetComputedStyle));

      const withBoard = (html) => html.replace("</main>", "<cg-board></cg-board></main>");

      test.each([["34"], ["5"]])(
        "starts on its tab after %s moves, and doesn't wait for its picture",
        async (moves) => {
          await open((html) => withBoard(reopen(moves)(html)));

          expect(openTab()).toEqual("Review");
          expect(title()).toEqual("Reading your game");
          await vi.waitFor(() => expect(askedForTheGame()).toHaveLength(1));
        },
      );

      test("reads its picture for the next time, even if Lichess refuses the game", async () => {
        fetch.mockResolvedValue(new Response(null, { status: TOO_MANY_REQUESTS }));
        await open((html) => withBoard(reopen(34)(html)));

        await vi.waitFor(() => expect(decode).toHaveBeenCalled());
      });

      test("shows nothing on the analysis page until there is a card", async () => {
        fetch.mockReturnValue(new Promise(() => {}));
        await open((html) => withBoard(finish(html)));

        await vi.waitFor(() => expect(askedForTheGame()).toHaveLength(1));
        expect(document.querySelector(".ca_postgame")).not.toBeInTheDocument();
      });
    });

    test("starts with the card on the analysis page too", async () => {
      await open(finish);

      expect(title()).toEqual("It came down to move 35");
      expect(askedForTheGame()).toEqual([]);
    });

    test("starts on its tab when there's no card yet, and says that Stockfish starts only once it does", async () => {
      delete chrome.storage.session.items.keptCards;
      const onMessage = createEvent();
      chrome.runtime.onMessage = onMessage;
      askBackground.mockReturnValue(new Promise(() => {}));
      const { promise: lichessAnswers, resolve: answer } = Promise.withResolvers();
      fetch.mockImplementation(async (address) => {
        await (String(address).includes("/game/export/") ? lichessAnswers : new Promise(() => {}));
        return Response.json(toLichessExport(finishedGame("whereTurned")));
      });
      await open(reopen(34));
      const step = () => panel().querySelector(".ca_postgame__step").textContent.trim();

      expect(openTab()).toEqual("Review");
      expect([title(), step()]).toEqual(["Reading your game", ""]);

      await act(async () => answer());
      await vi.waitFor(() => expect(askBackground).toHaveBeenCalled());
      await act(async () => onMessage.tell({ action: "POSTGAME_READING" }));
      expect([title(), step()]).toEqual(["Reading your game", "Starting Stockfish"]);
    });

    test("starts on the last tab when the game may have been too short for a card", async () => {
      delete chrome.storage.session.items.keptCards;
      await open(reopen(5));

      expect(tabs()).toHaveLength(4);
      expect(openTab()).toEqual("Clock");
    });

    test("starts with the sign-in for a player who isn't connected", async () => {
      delete storage.items.lichessAccessToken;
      await open(reopen(34));

      expect(within(panel()).getByRole("button", { name: "Connect with Lichess" })).toBeInTheDocument();
      expect(panel().querySelector(".ca_postgame")).not.toBeInTheDocument();
    });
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
