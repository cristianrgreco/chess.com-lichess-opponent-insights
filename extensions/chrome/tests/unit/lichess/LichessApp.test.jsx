import { act, fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import LichessApp from "@/lichess/LichessApp.jsx";
import { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import * as api from "@/shared/api.js";
import { ApiError } from "@/shared/api.js";
import { createAnalytics, createAnalyticsWithoutGames, createOpening } from "../../analytics.js";
import { finishedGame, toLichessExport } from "../../finished-games.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";
import { createEvent } from "../chrome-event.js";
import { createStorageArea } from "../chrome-storage.js";

vi.mock("@/shared/api", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchUserAnalytics: vi.fn(),
}));

const extension = chrome;
const gameInfo = { user: "me", opponent: "opponent", opponentColour: "black", gameType: "blitz" };

let background;
let storage;
let width;
let resizeTo;

vi.stubGlobal(
  "ResizeObserver",
  class {
    constructor(onResize) {
      resizeTo = (newWidth) =>
        act(async () => {
          width = newWidth;
          onResize();
        });
    }
    observe() {}
    disconnect() {}
  },
);

function createBackground() {
  const waiting = new Map();
  return {
    sendMessage: vi.fn(({ action }) => new Promise((resolve) => waiting.set(action, resolve))),
    answer: (action, answer) => act(async () => waiting.get(action)(answer)),
  };
}

const openPanel = (savedConnection, savedTab = null) =>
  act(async () => render(<LichessApp gameInfo={gameInfo} savedConnection={savedConnection} savedTab={savedTab} />));

beforeEach(() => {
  width = 316;
  background = createBackground();
  storage = createStorageArea();
  vi.stubGlobal("chrome", {
    ...extension,
    runtime: { ...extension.runtime, sendMessage: background.sendMessage },
    storage: { sync: storage },
  });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ width }));
});

const signIn = (savedTab) => openPanel({ state: CONNECTION.connected, accessToken: "token" }, savedTab);
const signOut = ({ expired = false } = {}) => openPanel({ state: expired ? CONNECTION.expired : CONNECTION.connect });
const tab = (name) => screen.getByRole("tab", { name });
const openTab = (name) => act(async () => tab(name).click());
const selectedTab = () => screen.getByRole("tab", { selected: true }).textContent;
const visibleTiles = () =>
  Array.from(document.querySelectorAll(".ca_tile")).filter(({ style }) => style.opacity === "1");
const tiles = (tone) => document.querySelectorAll(`.ca_tile--${tone}`).length;

describe("signing in", () => {
  test("previews the tabs when there is no access token", async () => {
    await signOut();

    expect(screen.getByRole("heading", { name: "Know who you’re playing" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual([
      "Results",
      "Openings",
      "Finishes",
      "Clock",
    ]);
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(api.fetchUserAnalytics).not.toHaveBeenCalled();
  });

  test("asks to reconnect when the access token has expired", async () => {
    await signOut({ expired: true });

    expect(screen.getByRole("heading", { name: "Time to reconnect" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reconnect with Lichess" })).toBeInTheDocument();
  });

  test("waits for Lichess, then shows the insights", async () => {
    await signOut();
    await act(async () => screen.getByRole("button", { name: "Connect with Lichess" }).click());

    expect(background.sendMessage).toHaveBeenCalledWith({ action: "AUTH_LICHESS", payload: { user: "me" } });
    expect(screen.getByRole("heading", { name: "Waiting for Lichess" })).toBeInTheDocument();
    const waiting = screen.getByRole("button", { name: "Waiting…" });
    expect(waiting).toHaveAttribute("aria-disabled", "true");
    waiting.focus();
    await act(async () => waiting.click());
    expect(background.sendMessage).toHaveBeenCalledOnce();

    await background.answer("AUTH_LICHESS", { accessToken: { value: "token" } });

    expect(api.fetchUserAnalytics.mock.lastCall[4]).toEqual("token");
    expect(screen.getByText("Last 60 games")).toBeInTheDocument();
    expect(document.querySelector(".ca_lichess")).toHaveFocus();
  });

  test("offers to try again when signing in fails", async () => {
    await signOut();
    await act(async () => screen.getByRole("button", { name: "Connect with Lichess" }).click());
    await background.answer("AUTH_LICHESS", {});

    expect(screen.getByRole("alert")).toHaveTextContent("That didn’t connect");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  test("asks to reconnect when Lichess rejects the access token", async () => {
    storage.items.lichessAccessToken = '{"value":"token"}';
    api.fetchUserAnalytics.mockRejectedValue(new ApiError(401));
    await signIn();

    expect(screen.getByRole("heading", { name: "Time to reconnect" })).toBeInTheDocument();
    expect(storage.items).toEqual({});
  });

  test("offers to try again on a page left open while the extension was updated", async () => {
    await signOut();
    vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);

    await act(async () => screen.getByRole("button", { name: "Connect with Lichess" }).click());

    expect(screen.getByRole("alert")).toHaveTextContent("That didn’t connect");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });
});

describe("tabs", () => {
  test("shows the results first, with one tile for every game", async () => {
    await signIn();

    expect(selectedTab()).toEqual("Results");
    expect(screen.getByText("50%", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("won as Black")).toBeInTheDocument();
    expect([tiles("win"), tiles("draw"), tiles("lose")]).toEqual([30, 6, 24]);
  });

  test("open on a page left open while the extension was updated", async () => {
    await signIn();
    vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);

    for (const name of ["Openings", "Finishes", "Clock", "Results"]) {
      await openTab(name);
      expect(selectedTab()).toEqual(name);
    }
    expect(screen.getByText("won as Black")).toBeInTheDocument();
  });

  test("keeps every game on the board when changing tab", async () => {
    await signIn();

    for (const name of ["Openings", "Finishes"]) {
      await openTab(name);
      expect([tiles("win"), tiles("draw"), tiles("lose")]).toEqual([30, 6, 24]);
    }
  });

  test("lists the variations of each opening, with how often they were played", async () => {
    const variations = { "Classical Variation": 3, "Giuoco Piano": 5, "Two Knights Defense": 1 };
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({
        openings: [
          createOpening("Italian Game", { win: 6, lose: 4, variations }),
          createOpening("Scotch Game", { win: 4 }),
        ],
      }),
    );
    await signIn();
    await openTab("Openings");

    const openings = Array.from(document.querySelectorAll(".ca_row_label"), ({ textContent }) => textContent);
    expect(openings).toEqual(["Italian Game6/10Giuoco Piano×5Classical×3", "Scotch Game4/4"]);
  });

  test("merges the squares into bars, and takes them apart again on the board", async () => {
    await signIn();
    expect(visibleTiles()).toHaveLength(60);

    await openTab("Openings");
    expect(visibleTiles()).toHaveLength(3);

    await openTab("Finishes");
    expect(visibleTiles()).toHaveLength(5);

    await openTab("Results");
    expect(visibleTiles()).toHaveLength(60);
  });

  test("merges the squares into columns of the typical time per move on the clock tab", async () => {
    await signIn();
    await openTab("Clock");

    expect(tiles("shade")).toEqual(64);
    expect(visibleTiles()).toHaveLength(10);
    expect(screen.getByText("3s")).toBeInTheDocument();
    expect(screen.getByText("5:00 left")).toBeInTheDocument();
  });

  test("says which side of the endings is wins, where there's room", async () => {
    await signIn();
    await openTab("Finishes");
    expect(document.querySelector(".ca_endings_legend")).toHaveTextContent("winslosses");

    await resizeTo(224);
    expect(document.querySelector(".ca_endings_legend")).toBeInTheDocument();
    await resizeTo(223);

    expect(document.querySelector(".ca_endings_legend")).toBeNull();
  });

  test("gives every tab its own insight", async () => {
    await signIn();
    const insights = [];
    for (const name of ["Results", "Openings", "Finishes", "Clock"]) {
      await openTab(name);
      insights.push(document.querySelector(".ca_insight b").textContent);
    }

    expect(insights).toEqual([
      "Well below their best",
      "Italian Game",
      "Often plays on until mate",
      expect.stringMatching(/^Slowest from/),
    ]);
  });

  test.each([
    ["the last used tab", "ENDINGS", "Finishes"],
    ["the results when the last used tab, STATS, no longer exists", "STATS", "Results"],
    ["the results when the last used tab, NOTES, no longer exists", "NOTES", "Results"],
  ])("opens %s", async (_, savedTab, name) => {
    await signIn(savedTab);

    expect(selectedTab()).toEqual(name);
  });

  test("moves between tabs with the arrow keys", async () => {
    await signIn();
    fireEvent.keyDown(tab("Results"), { key: "ArrowLeft" });
    expect(selectedTab()).toEqual("Clock");
    expect(tab("Clock")).toHaveFocus();

    fireEvent.keyDown(tab("Clock"), { key: "ArrowRight" });
    expect(selectedTab()).toEqual("Results");
  });

  test("leave the arrow keys to Lichess, unless the player went to them with the keyboard", async () => {
    const lichess = vi.fn();
    document.addEventListener("keydown", lichess);
    await signIn();

    expect(fireEvent.mouseDown(tab("Openings"))).toEqual(false);
    fireEvent.keyDown(tab("Results"), { key: "ArrowRight" });
    expect(lichess).not.toHaveBeenCalled();
    fireEvent.keyDown(tab("Openings"), { key: "f" });
    expect(lichess).toHaveBeenCalledOnce();

    document.removeEventListener("keydown", lichess);
  });
});

describe("while loading", () => {
  const status = () => screen.queryByRole("status");
  const shining = () => document.querySelectorAll(".ca_shine").length;

  beforeEach(() => {
    api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));
  });

  test("outlines the open tab, with the text that is already known", async () => {
    await signIn();

    const texts = {};
    for (const name of ["Results", "Openings", "Finishes", "Clock"]) {
      await openTab(name);
      expect(status()).toHaveTextContent("Looking up their games");
      expect(shining()).toBeGreaterThan(0);
      expect(visibleTiles()).toHaveLength(0);
      texts[name] = screen.getByRole("tabpanel").textContent;
    }

    expect(texts).toEqual({
      Results: "won as Black",
      Openings: "",
      Finishes: "CheckmateResignationOn timeOtherwinslosses",
      Clock: "Time per move0:00",
    });
  });

  test("explains the board only once there are games on it", async () => {
    let arrive;
    api.fetchUserAnalytics.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    await signIn();
    expect(screen.queryByTitle("Each square is a game")).not.toBeInTheDocument();

    await act(async () => arrive(createAnalytics()));

    expect(screen.getByTitle("Each square is a game")).toBeInTheDocument();
    expect(status()).not.toBeInTheDocument();
    expect(shining()).toEqual(0);
  });

  test("stops looking busy when loading fails", async () => {
    api.fetchUserAnalytics.mockRejectedValue(new ApiError(502));
    await signIn();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(status()).not.toBeInTheDocument();
    expect(shining()).toEqual(0);
    expect(document.querySelector(".ca_facts")).toHaveTextContent("Rating–Peak–Puzzles–Accuracy–Disconnects–");
  });

  test("doesn't look busy while signed out", async () => {
    await signOut();

    expect(status()).not.toBeInTheDocument();
    expect(shining()).toEqual(0);
  });
});

describe("without insights", () => {
  test("says so on every tab when there are no games", async () => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalyticsWithoutGames());
    await signIn();
    expect(screen.getByText("No recent games")).toBeInTheDocument();

    for (const name of ["Openings", "Finishes", "Clock"]) {
      await openTab(name);
      expect(screen.getByText("No recent games to show.")).toBeInTheDocument();
    }
  });

  test("shows dashes for a player whose ratings are hidden, next to everything else", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({
        performance: { currentRating: null, highestRating: null, totalNumberOfGames: 0, totalNumberOfDisconnects: 0 },
        puzzles: null,
        accuracy: null,
      }),
    );
    await signIn();

    const facts = Array.from(document.querySelectorAll(".ca_facts__fact"), ({ textContent }) => textContent);
    expect(facts).toEqual(["Rating–", "Peak–", "Puzzles–", "Accuracy–", "Disconnects–"]);
    expect(screen.getByText("Last 60 games")).toBeInTheDocument();
    expect(screen.getByText("Won last 2")).toBeInTheDocument();
    for (const name of ["Openings", "Finishes", "Clock"]) {
      await openTab(name);
      expect(screen.queryByText("No recent games to show.")).not.toBeInTheDocument();
      expect(document.querySelector(".ca_insight")).toBeInTheDocument();
    }
  });

  test("says so on the clock tab when no move times are known", async () => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalytics({ moveTimes: [] }));
    await signIn();
    await openTab("Clock");

    expect(screen.getByText("No clock times to show.")).toBeInTheDocument();
  });

  test("loads the analytics when tried again after failing", async () => {
    api.fetchUserAnalytics.mockRejectedValueOnce(new ApiError(502));
    await signIn();
    expect(screen.getByRole("alert")).toHaveTextContent("Lichess may be busy.");

    await act(async () => screen.getByRole("button", { name: "Try again" }).click());

    expect(screen.getByText("Last 60 games")).toBeInTheDocument();
  });
});

describe("after a game", () => {
  const SCHOLARS_MATE = "e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#";
  const game = finishedGame("missedMate");
  const card = {
    words: { title: "You missed checkmate", text: "You had mate in one.", button: "Find the mate" },
    position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    side: "white",
    address: "https://chessgameinsights.com/lichess/abcd1234#side=white",
  };
  let sendMessage;
  let onMessage;

  const finish = () =>
    act(async () => {
      document.body.insertAdjacentHTML("beforeend", '<div class="result-wrap"><p class="result">1-0</p></div>');
    });
  const waitForLichess = () => act(async () => vi.runAllTimersAsync());
  const link = () => screen.getByRole("link");
  const savedTab = () => JSON.parse(storage.items.preferences).currentTab;

  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState(null, "", "/game/abcd1234");
    sendMessage = vi.fn(async () => card);
    onMessage = createEvent();
    vi.stubGlobal("chrome", { ...chrome, runtime: { ...chrome.runtime, id: "extension", onMessage, sendMessage } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(toLichessExport(game))),
    );
  });

  afterEach(() => {
    document.querySelector(".result-wrap")?.remove();
    window.history.replaceState(null, "", "/");
    vi.useRealTimers();
  });

  test("asks Lichess for the game once, and only after it ends", async () => {
    await signIn();
    await waitForLichess();
    expect(fetch).not.toHaveBeenCalled();

    await finish();
    await waitForLichess();

    expect(selectedTab()).toEqual("Review");
    expect(link()).toHaveTextContent("Find the mate");
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/game\/export\/abcd1234\?/),
      expect.objectContaining({ headers: { Accept: "application/json" } }),
    );
  });

  test("opens its tab once Stockfish starts, and says that it's reading the game", async () => {
    const answers = [Promise.withResolvers(), Promise.withResolvers()];
    fetch.mockReturnValue(answers[0].promise);
    sendMessage.mockReturnValue(answers[1].promise);
    await signIn();
    await finish();
    await waitForLichess();
    expect(screen.queryByRole("tab", { name: "Review" })).not.toBeInTheDocument();
    expect(sendMessage).not.toHaveBeenCalled();

    await act(async () => answers[0].resolve(Response.json(toLichessExport(game))));
    expect(screen.queryByRole("tab", { name: "Review" })).not.toBeInTheDocument();

    await act(async () => onMessage.tell({ action: "POSTGAME_READING" }));
    expect(selectedTab()).toEqual("Review");
    expect(document.querySelector(".ca_postgame h2")).toHaveTextContent("Reading your game");

    await act(async () => answers[1].resolve(card));
    expect(link()).toHaveTextContent("Find the mate");
  });

  test("never opens a tab for a game that's too short to say something about", async () => {
    const opened = vi.fn();
    const watcher = new MutationObserver(() => screen.queryByRole("tab", { name: "Review" }) && opened());
    watcher.observe(document.body, { childList: true, subtree: true });
    fetch.mockImplementation(async () => Response.json({ ...toLichessExport(game), moves: SCHOLARS_MATE }));
    await signIn();
    await finish();
    await waitForLichess();
    watcher.disconnect();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(opened).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  test.each([
    [249, ""],
    [250, "Review"],
  ])("names its tab only where five names fit: %ipx", async (panelWidth, name) => {
    await signIn();
    await finish();
    await waitForLichess();
    await resizeTo(panelWidth);

    expect(tab("Review").textContent).toEqual(name);
  });

  test("links to the website when Lichess is busy, without asking again or starting the engine", async () => {
    fetch.mockResolvedValue(new Response(null, { status: 429 }));
    await signIn();
    await finish();
    await waitForLichess();

    expect(selectedTab()).toEqual("Review");
    expect(link()).toHaveAttribute("href", "https://chessgameinsights.com/lichess/abcd1234#side=white");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  test("asks for a rating under the card until it's closed, also after looking at another tab", async () => {
    storage.items.ratingRequest = { games: 5 };
    await signIn();
    await finish();
    await waitForLichess();
    expect(screen.getByRole("link", { name: "Rate us" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Report a problem" })).toBeInTheDocument();

    await act(async () => screen.getByRole("button", { name: "Don’t ask again" }).click());
    await openTab("Results");
    await openTab("Review");

    expect(link()).toHaveTextContent("Find the mate");
    expect(storage.items.ratingRequest).toEqual({ isClosed: true });
  });

  test("does nothing for a player who isn't connected to Lichess", async () => {
    await signOut();
    await finish();
    await waitForLichess();

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  test("leaves the other tabs as they were, and remembers only those", async () => {
    await signIn();
    await openTab("Finishes");
    await finish();
    await waitForLichess();
    expect(selectedTab()).toEqual("Review");
    expect(savedTab()).toEqual("ENDINGS");

    await openTab("Openings");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(document.querySelector(".ca_row_label")).toBeVisible();

    await openTab("Review");
    expect(link()).toBeInTheDocument();
    expect(savedTab()).toEqual("OPENINGS");
  });
});
