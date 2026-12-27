import { act, cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import "@/chesscom/page-board.iife.js";
import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import { readSavedOpen } from "@/chesscom/hooks/useSavedOpen.js";
import * as api from "@/shared/api.js";
import { createAnalytics } from "../../analytics.js";
import { setBoard, TEN_MINUTES } from "../../e2e/chesscom-board.js";
import { finishedGame, toChesscomBoard } from "../../finished-games.js";
import { CHROME_AFTER_AN_UPDATE } from "../chrome-after-an-update.js";
import { createEvent } from "../chrome-event.js";
import { createStorageArea } from "../chrome-storage.js";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
}));

const lookups = () => api.fetchUserAnalytics.mock.calls.map(([, name, colour, gameType]) => [name, colour, gameType]);
const panel = () => document.querySelector(".ca_chesscom");
const isOpen = () => panel().dataset.open === "true";
const opponentOnPanel = () => panel()?.querySelector("h1").textContent;
const clickHandle = () => act(async () => document.querySelector(".ca_chesscom__handle").click());
const showBoard = (board) => act(async () => setBoard(board));
const meet = (opponent, board) => showBoard({ white: opponent, ...board });

async function moveTo(path) {
  await act(async () => {
    window.history.pushState(null, "", path);
    navigation.dispatchEvent(new Event("currententrychange"));
  });
}

async function open() {
  render(<ChesscomPageWrapper savedOpen={await readSavedOpen()} />);
  await act(async () => {});
}

beforeEach(async () => {
  window.history.replaceState(null, "", "/game/live/123");
  vi.stubGlobal("chrome", { storage: { local: createStorageArea() } });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
  setBoard();
  await open();
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
  document.querySelector("wc-chess-board")?.remove();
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

  expect(opponentOnPanel()).toEqual("AnotherOpponent");
  expect(isOpen()).toEqual(false);
});

test("stays closed if it was closed before a game against a guest", async () => {
  await clickHandle();
  await meet("Guest1498091042");

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(false);
});

test("stays closed after a game against a guest, even if the extension was updated in between", async () => {
  await clickHandle();
  vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);
  await meet("Guest1498091042");

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(false);
});

test("stays as the player left it on the next page", async () => {
  await clickHandle();
  cleanup();
  await open();
  expect(isOpen()).toEqual(false);

  await clickHandle();
  cleanup();
  await open();
  expect(isOpen()).toEqual(true);
});

test("opens and closes when the browser's storage isn't available", async () => {
  vi.stubGlobal("chrome", {});
  cleanup();
  await open();
  expect(isOpen()).toEqual(true);

  await clickHandle();
  expect(isOpen()).toEqual(false);
});

test("opens for the next opponent if the last one failed to load", async () => {
  api.fetchUserAnalytics.mockRejectedValueOnce(new Error("Failed"));
  cleanup();
  await open();
  expect(isOpen()).toEqual(false);

  await meet("AnotherOpponent");

  expect(isOpen()).toEqual(true);
});

test.each([
  ["against a guest", () => meet("Guest1498091042")],
  ["a daily one", () => meet("AnotherOpponent", { timeControl: null })],
  ["a variant", () => meet("AnotherOpponent", { variant: "chess960" })],
  ["against a bot, which only the address shows", () => moveTo("/game/computer/123")],
  ["about to be against a bot", () => moveTo("/play/computer")],
])("goes away when the next game is %s", async (_, start) => {
  await start();

  expect(panel()).not.toBeInTheDocument();
  expect(lookups()).toEqual([["OpponentName", "white", "blitz"]]);
});

test("keeps the last opponent until the next game has an address", async () => {
  await moveTo("/play/online/new");
  await meet("AnotherOpponent");
  expect(opponentOnPanel()).toEqual("OpponentName");

  await moveTo("/game/live/456");
  expect(opponentOnPanel()).toEqual("AnotherOpponent");
  expect(isOpen()).toEqual(true);
});

test("follows a new board, when Chess.com replaces the one on the page", async () => {
  await act(async () => {
    document.querySelector("wc-chess-board").remove();
    setBoard({ white: "AnotherOpponent" });
  });

  expect(opponentOnPanel()).toEqual("AnotherOpponent");
});

test("keeps the last opponent while Chess.com looks for the next one", async () => {
  await meet("?", { black: "?", timeControl: null });

  expect(opponentOnPanel()).toEqual("OpponentName");
});

test("looks the opponent up once, however often the board is turned", async () => {
  for (const isFlipped of [false, true, false]) await showBoard({ isFlipped });

  expect(lookups()).toEqual([["OpponentName", "white", "blitz"]]);
});

describe("after a game", () => {
  const LONG_ENOUGH_TO_SETTLE_MS = 1000;
  const card = {
    words: { title: "It came down to move 6", text: "They took your knight.", button: "See move 6" },
    position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
    side: "black",
    address: "https://chessgameinsights.com/chesscom/1#side=black",
  };
  const game = finishedGame("whereTurned");
  const review = () => screen.queryByRole("region", { name: "Review" });
  const settle = () => act(async () => vi.advanceTimersByTimeAsync(LONG_ENOUGH_TO_SETTLE_MS));
  const gamesRead = () => sendMessage.mock.calls.flatMap(([{ payload }]) => payload?.game ?? []);
  const wasStopped = () => sendMessage.mock.calls.some(([{ action }]) => action === "STOP_POSTGAME_ANALYSIS");
  let sendMessage;
  let onMessage;

  async function finish(board, played = game) {
    await showBoard({ ...toChesscomBoard(played), ...board });
    await settle();
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    cleanup();
    api.fetchUserAnalytics.mockClear();
    sendMessage = vi.fn(async ({ action }) => (action === "FIND_POSTGAME_CARD" ? card : undefined));
    onMessage = createEvent();
    vi.stubGlobal("chrome", { ...chrome, runtime: { id: "extension", onMessage, sendMessage } });
    await open();
  });

  afterEach(() => vi.useRealTimers());

  test("everything follows from one game to the next, with nothing on the page but the board", async () => {
    await settle();
    expect(opponentOnPanel()).toEqual("OpponentName");
    expect(review()).not.toBeInTheDocument();

    await finish();
    expect(review()).toHaveTextContent("It came down to move 6");
    expect(gamesRead()).toMatchObject([{ id: "123", side: "black", moves: game.moves.split(" ") }]);
    expect(opponentOnPanel()).toEqual("OpponentName");

    await moveTo("/game/live/124");
    await meet("AnotherOpponent", { timeControl: TEN_MINUTES });
    expect(review()).not.toBeInTheDocument();
    expect(opponentOnPanel()).toEqual("AnotherOpponent");
    expect(lookups()).toEqual([
      ["OpponentName", "white", "blitz"],
      ["AnotherOpponent", "white", "rapid"],
    ]);

    await finish({ white: "AnotherOpponent" });
    expect(gamesRead()).toMatchObject([{ id: "123" }, { id: "124" }]);
  });

  test("carries on without a card when the extension was updated while the page was open", async () => {
    vi.stubGlobal("chrome", CHROME_AFTER_AN_UPDATE);
    await clickHandle();
    expect(isOpen()).toEqual(false);

    await finish();
    expect(opponentOnPanel()).toEqual("OpponentName");
    expect(review()).not.toBeInTheDocument();

    await meet("AnotherOpponent");
    expect(opponentOnPanel()).toEqual("AnotherOpponent");
    expect(lookups()).toHaveLength(2);
  });

  test("shows the card again after a reload", async () => {
    cleanup();
    setBoard(toChesscomBoard(game));
    await open();
    await settle();

    expect(review()).toHaveTextContent("It came down to move 6");
  });

  test("stops the engine when the next game starts", async () => {
    const analysis = Promise.withResolvers();
    sendMessage.mockReturnValue(analysis.promise);
    await finish();
    expect(review()).not.toBeInTheDocument();
    await act(async () => onMessage.tell({ action: "POSTGAME_READING" }));
    expect(review()).toHaveTextContent("Reading your game");
    expect(wasStopped()).toBe(false);

    await meet("AnotherOpponent");

    expect(review()).not.toBeInTheDocument();
    expect(wasStopped()).toBe(true);
    await act(async () => analysis.resolve());
  });

  test("doesn't read the last game as the next one, however long the board takes to follow the address", async () => {
    await finish();
    sendMessage.mockClear();

    await moveTo("/game/live/124");
    await settle();
    await meet("AnotherOpponent");
    await settle();

    expect(gamesRead()).toEqual([]);
    expect(review()).not.toBeInTheDocument();
  });

  test("reads each game under its own number when Back and Forward change the address before the board", async () => {
    const next = finishedGame("closeWin");
    await finish();
    await moveTo("/game/live/124");
    await meet("OpponentName");
    await finish({}, next);
    expect(gamesRead()).toMatchObject([{ id: "123" }, { id: "124", moves: next.moves.split(" ") }]);

    for (const [id, played] of [
      ["123", game],
      ["124", next],
    ]) {
      sendMessage.mockClear();
      await moveTo(`/game/live/${id}`);
      await settle();
      expect(gamesRead()).toEqual([]);
      expect(review()).not.toBeInTheDocument();

      await finish({}, played);
      expect(gamesRead()).toMatchObject([{ id, moves: played.moves.split(" ") }]);
      expect(review()).toBeInTheDocument();
    }
  });

  test("reads each game under its own number when the board changes before the address", async () => {
    const next = finishedGame("closeWin");
    await finish();
    await finish({}, next);
    expect(gamesRead()).toMatchObject([{ id: "123", moves: game.moves.split(" ") }]);

    await moveTo("/game/live/124");
    await settle();

    expect(gamesRead()).toMatchObject([{ id: "123" }, { id: "124", moves: next.moves.split(" ") }]);
  });

  test("shows the card again when the player comes back before the board has changed", async () => {
    await finish();
    await moveTo("/game/live/124");
    await settle();
    expect(review()).not.toBeInTheDocument();

    await moveTo("/game/live/123");
    await settle();

    expect(review()).toBeInTheDocument();
    expect(gamesRead()).toMatchObject([{ id: "123" }, { id: "123" }]);
  });

  test.each([
    ["came after its result", (line) => line.slice(0, -1)],
    ["was too late to count", (line) => [...line, { san: "a3", time: 0 }]],
  ])("knows the last game from the next one when its last move %s", async (_, settleLine) => {
    const { line, ...board } = toChesscomBoard(game);
    await showBoard({ ...board, line: settleLine(line) });
    await finish();
    expect(gamesRead()).toMatchObject([{ id: "123", moves: game.moves.split(" ") }]);

    await moveTo("/game/live/124");
    await settle();

    expect(gamesRead()).toHaveLength(1);
  });

  test("shows no card for somebody else's game", async () => {
    await finish({ username: "Stranger" });

    expect(review()).not.toBeInTheDocument();
    expect(gamesRead()).toEqual([]);
  });
});
