import { act, cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import "@/chesscom/page-board.iife.js";
import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import * as api from "@/shared/api.js";
import { createAnalytics } from "../../analytics.js";
import { finishedGame, readChesscomEnd, writeChesscomModal, writeChesscomMoves } from "../../finished-games.js";
import { createStorageArea } from "../chrome-storage.js";
import { enterFocusMode, finishOnBoard, loadPage, setBoard, signIn, turnChesscomBoard } from "../page-fixtures.js";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
}));

const { i18n } = chrome;
const page = document.createElement("div");
const USERNAMES = "[data-test-element='user-tagline-username'], .user-tagline-compact-username";
const opponents = () => api.fetchUserAnalytics.mock.calls.map(([, name, colour]) => [name, colour]);
const isOpen = () => document.querySelector(".ca_chesscom").dataset.open === "true";
const clickHandle = () => act(async () => document.querySelector(".ca_chesscom__handle").click());

async function meet(opponent) {
  await act(async () => {
    page.querySelector(`.player-top :is(${USERNAMES})`).textContent = opponent;
  });
}

async function moveTo(path) {
  await act(async () => {
    window.history.pushState(null, "", path);
    navigation.dispatchEvent(new Event("currententrychange"));
  });
}

beforeEach(async () => {
  window.history.replaceState(null, "", "/game/live/123");
  vi.stubGlobal("navigation", new EventTarget());
  vi.stubGlobal("chrome", { i18n, storage: { local: createStorageArea() } });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
  page.innerHTML = loadPage("chesscom-game.html").body.innerHTML;
  document.body.append(page);
  signIn(document);
  render(<ChesscomPageWrapper />);
  await act(async () => {});
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
  delete document.documentElement.dataset.caUsername;
});

test("shows insights about the opponent on the page", () => {
  expect(screen.getByRole("heading", { name: "OpponentName" })).toBeInTheDocument();
});

test("stays open while the next opponent loads", async () => {
  expect(isOpen()).toEqual(true);
  api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));

  await meet("AnotherOpponent");

  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
  expect(screen.getByText("Looking up their games")).toBeInTheDocument();
  expect(isOpen()).toEqual(true);
});

test("settles the sections only for an opponent whose outline was visible", async () => {
  const settling = () => document.querySelector(".ca_chesscom__insights--settling");
  expect(settling()).not.toBeInTheDocument();

  await meet("AnotherOpponent");
  expect(settling()).toBeInTheDocument();

  await clickHandle();
  await meet("ThirdOpponent");
  expect(settling()).not.toBeInTheDocument();
});

test("stays closed for the next opponent if it was closed", async () => {
  await clickHandle();
  expect(isOpen()).toEqual(false);

  await meet("AnotherOpponent");

  expect(screen.getByText("AnotherOpponent", { selector: "h1" })).toBeInTheDocument();
  expect(isOpen()).toEqual(false);
});

test("stays closed if it was closed before a game against a guest", async () => {
  await clickHandle();
  await meet("Guest1498091042");

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(false);
});

test("opens for the next opponent if the last one failed to load", async () => {
  api.fetchUserAnalytics.mockRejectedValueOnce(new Error("Failed"));
  cleanup();
  render(<ChesscomPageWrapper />);
  await act(async () => {});
  expect(isOpen()).toEqual(false);

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(true);
});

test("goes away when the next opponent is a guest", async () => {
  await meet("Guest1498091042");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away when the next opponent's name can't be a username", async () => {
  await meet("Gotham Chess");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away when the next game is against a bot", async () => {
  await moveTo("/game/computer/123");
  await meet("Grook");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away when the address shows that the opponent is a bot, even if nothing on the page changes", async () => {
  await meet("Grook");
  await moveTo("/game/computer/123");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("goes away on the page for playing bots", async () => {
  await moveTo("/play/computer");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});

test("doesn't look up a bot that is still on the board when the next game's address arrives", async () => {
  await moveTo("/game/computer/123");
  await meet("Grook");
  api.fetchUserAnalytics.mockClear();

  await moveTo("/game/live/456");
  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
  expect(api.fetchUserAnalytics).not.toHaveBeenCalled();

  await meet("AnotherOpponent");
  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
});

test("keeps the last opponent until the next game has an address", async () => {
  await moveTo("/play/online/new");
  await meet("AnotherOpponent");
  expect(screen.getByRole("heading", { name: "OpponentName" })).toBeInTheDocument();
  expect(isOpen()).toEqual(true);

  await moveTo("/game/live/456");
  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
  expect(isOpen()).toEqual(true);
});

test("looks up the next opponent when Chess.com replaces the player's elements", async () => {
  await act(async () => {
    const player = page.querySelector(".player-top");
    const next = player.cloneNode(true);
    next.querySelector("[data-test-element='user-tagline-username']").textContent = "AnotherOpponent";
    next.querySelector(".clock-top").classList.replace("clock-white", "clock-black");
    player.replaceWith(next);
  });

  expect(opponents()).toEqual([
    ["OpponentName", "white"],
    ["AnotherOpponent", "black"],
  ]);
});

test("waits for the flag while Chess.com is looking for an opponent, in any language", async () => {
  const flag = page.querySelector(".player-top [data-user-block-part='flag']");
  flag.remove();
  await meet("Adversario");
  expect(opponents()).toEqual([["OpponentName", "white"]]);

  page.querySelector(".player-top .cc-user-block-component").append(flag);
  await meet("AnotherOpponent");

  expect(opponents()).toEqual([
    ["OpponentName", "white"],
    ["AnotherOpponent", "white"],
  ]);
});

test("looks the opponent up once, however often the board is turned", async () => {
  for (let turn = 0; turn < 3; turn++) {
    let swapNames;
    await act(async () => (swapNames = turnChesscomBoard(document, { areNamesLate: true })));
    await act(async () => swapNames());
  }

  expect(opponents()).toEqual([["OpponentName", "white"]]);
});

describe("when the next game can't be looked up", () => {
  afterEach(async () => {
    expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
    expect(opponents()).toEqual([["OpponentName", "white"]]);
    document.querySelector("wc-chess-board")?.remove();
  });

  test("goes away in Focus mode when the board doesn't give the speed", async () => {
    await act(async () => enterFocusMode(document));
    expect(document.querySelector(".ca_chesscom")).toBeInTheDocument();

    setBoard(document);
    await meet("AnotherOpponent");
  });

  test.each(["game-time-daily", "game-type-960-live"])("goes away for other games (%s)", async (glyph) => {
    await act(async () => page.querySelector("[data-glyph]").setAttribute("data-glyph", glyph));
    await meet("AnotherOpponent");
  });
});

describe("after a game", () => {
  const LONG_ENOUGH_TO_SETTLE_MS = 1000;
  const card = {
    words: { title: "It came down to move 6", text: "They took your knight.", button: "See move 6" },
    position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    side: "black",
    address: "https://chessgameinsights.com/chesscom/1#side=black",
  };
  const review = () => screen.queryByRole("region", { name: "Review" });
  let sendMessage;

  async function open({ isPlaying }) {
    cleanup();
    page.innerHTML = loadPage("chesscom-game.html").body.innerHTML;
    if (!isPlaying) page.querySelector(".resign-button-component").remove();
    render(<ChesscomPageWrapper />);
    await act(async () => {});
  }

  async function finish() {
    const end = readChesscomEnd(finishedGame("whereTurned"));
    await act(async () => {
      page.querySelector(".resign-button-component")?.remove();
      page.insertAdjacentHTML("beforeend", writeChesscomMoves(end) + writeChesscomModal(end));
    });
    await act(async () => vi.advanceTimersByTimeAsync(LONG_ENOUGH_TO_SETTLE_MS));
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    window.history.replaceState(null, "", "/game/live/1");
    sendMessage = vi.fn(async ({ action }) => (action === "FIND_POSTGAME_CARD" ? card : undefined));
    const onMessage = { addListener() {}, removeListener() {} };
    vi.stubGlobal("chrome", { ...chrome, runtime: { id: "extension", onMessage, sendMessage } });
    await open({ isPlaying: true });
  });

  afterEach(() => vi.useRealTimers());

  test("shows the card until the next game starts", async () => {
    await finish();
    expect(review()).toHaveTextContent("It came down to move 6");

    await act(async () => {
      window.history.pushState(null, "", "/game/live/2");
      page.querySelector(".result-row").remove();
    });

    expect(review()).not.toBeInTheDocument();
  });

  test("shows the card again after a reload", async () => {
    await open({ isPlaying: false });
    await finish();

    expect(review()).toHaveTextContent("It came down to move 6");
  });

  describe("in Focus mode", () => {
    const settle = () => act(async () => vi.advanceTimersByTimeAsync(LONG_ENOUGH_TO_SETTLE_MS));
    const redraw = () => act(async () => document.body.append(document.createElement("i")));
    const wasStopped = () => sendMessage.mock.calls.some(([{ action }]) => action === "STOP_POSTGAME_ANALYSIS");

    afterEach(() => {
      document.querySelector("wc-chess-board")?.remove();
      document.querySelectorAll("body > i").forEach((element) => element.remove());
    });

    async function finishInFocusMode() {
      await act(async () => page.querySelector(".resign-button-component").remove());
      finishOnBoard(document, finishedGame("whereTurned"));
      await redraw();
      await settle();
    }

    test("stops the engine when the next game starts", async () => {
      const analysis = Promise.withResolvers();
      sendMessage.mockReturnValue(analysis.promise);
      await act(async () => enterFocusMode(document));
      await finishInFocusMode();
      expect(review()).toBeInTheDocument();
      expect(wasStopped()).toBe(false);

      setBoard(document, { gameType: "blitz" });
      await redraw();

      expect(review()).not.toBeInTheDocument();
      expect(wasStopped()).toBe(true);
      await act(async () => analysis.resolve());
    });

    test("keeps the card on the way in and out, without reading the game again", async () => {
      await finish();
      finishOnBoard(document, finishedGame("whereTurned"));
      const list = page.querySelector(".result-row").cloneNode(true);
      sendMessage.mockClear();

      await act(async () => enterFocusMode(document));
      await act(async () => page.insertAdjacentHTML("beforeend", '<div data-tab="game"></div>'));
      await act(async () => page.append(list));
      await settle();

      expect(review()).toHaveTextContent("It came down to move 6");
      expect(sendMessage).not.toHaveBeenCalled();
    });
  });

  test("shows no card for somebody else's game", async () => {
    signIn(document, "Stranger");
    await open({ isPlaying: false });
    await finish();

    expect(review()).not.toBeInTheDocument();
    expect(sendMessage).not.toHaveBeenCalled();
  });
});
