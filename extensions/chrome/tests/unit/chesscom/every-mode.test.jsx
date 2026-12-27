import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import "@/chesscom/page-board.iife.js";
import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import * as api from "@/shared/api.js";
import { createAnalytics } from "../../analytics.js";
import { finishedGame, readChesscomEnd, writeChesscomModal, writeChesscomMoves } from "../../finished-games.js";
import { createStorageArea } from "../chrome-storage.js";
import {
  enterFocusMode,
  enterTheatreMode,
  finishOnBoard,
  loadPage,
  setBoard,
  signIn,
  turnChesscomBoard,
} from "../page-fixtures.js";

vi.mock("@/shared/api", () => ({ fetchUserAnalytics: vi.fn() }));

const MODES = [
  ["the normal layout", () => {}],
  ["the normal layout with the board turned", turnChesscomBoard],
  ["Theatre mode", enterTheatreMode],
  ["Focus mode", enterFocusMode],
];
const LONG_ENOUGH_TO_SETTLE_MS = 1000;
const NAMES = "[data-test-element='user-tagline-username'], .user-tagline-compact-username";
const { i18n } = chrome;
const page = document.createElement("div");
const card = {
  words: { title: "It came down to move 6", text: "They took your knight.", button: "See move 6" },
  position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
  side: "black",
  address: "https://chessgameinsights.com/chesscom/1#side=black",
};
const game = finishedGame("whereTurned");
const sendMessage = vi.fn(async ({ action }) => (action === "FIND_POSTGAME_CARD" ? card : undefined));

const lookups = () => api.fetchUserAnalytics.mock.calls.map(([, ...lookup]) => lookup.slice(0, 3));
const opponentOnPanel = (name) => screen.queryByRole("heading", { name });
const shownCard = () => screen.queryByRole("region", { name: "Review" });
const gamesRead = () => sendMessage.mock.calls.flatMap(([{ payload }]) => payload?.game ?? []);
const settle = () => act(async () => vi.advanceTimersByTimeAsync(LONG_ENOUGH_TO_SETTLE_MS));

async function startGame({ id, opponent, gameType }) {
  const board = setBoard(document, { gameType, line: [{ san: "e4", time: 1799 }] });
  await act(async () => {
    window.history.pushState(null, "", `/game/${id}`);
    page.querySelectorAll(".move-list-row, .game-over-modal-shell-container").forEach((element) => element.remove());
    page.querySelector("[data-glyph]")?.setAttribute("data-glyph", `game-time-${gameType}`);
    [...page.querySelectorAll(NAMES)].find(({ textContent }) => textContent !== "MyUser").textContent = opponent;
  });
  await settle();
  return board;
}

async function finishGame() {
  const end = readChesscomEnd(game);
  finishOnBoard(document, game);
  await act(async () => {
    page.querySelector(".resign-button-component")?.remove();
    page.querySelector("[data-tab]")?.insertAdjacentHTML("afterend", writeChesscomMoves(end));
    page.insertAdjacentHTML("beforeend", writeChesscomModal(end));
  });
  await settle();
}

beforeEach(async () => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/game/1");
  vi.stubGlobal("navigation", new EventTarget());
  const onMessage = { addListener() {}, removeListener() {} };
  const storage = { local: createStorageArea() };
  vi.stubGlobal("chrome", { i18n, storage, runtime: { id: "extension", onMessage, sendMessage } });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
  page.innerHTML = loadPage("chesscom-game.html").body.innerHTML;
  document.body.append(page);
  signIn(document);
  render(<ChesscomPageWrapper />);
  await settle();
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
  delete document.documentElement.dataset.caUsername;
  document.querySelector("wc-chess-board")?.remove();
});

test.each(MODES)("everything works from one game to the next in %s", async (_, enter) => {
  await act(async () => enter(document));

  const { getLine } = await startGame({ id: 1, opponent: "OpponentName", gameType: "blitz" });
  expect(opponentOnPanel("OpponentName")).toBeInTheDocument();
  expect(lookups()).toEqual([["OpponentName", "white", "blitz"]]);
  expect(shownCard()).not.toBeInTheDocument();
  expect(getLine).not.toHaveBeenCalled();

  await finishGame();
  expect(shownCard()).toHaveTextContent("It came down to move 6");
  expect(gamesRead()).toMatchObject([{ id: "1", side: "black", moves: game.moves.split(" ") }]);
  expect(opponentOnPanel("OpponentName")).toBeInTheDocument();

  await startGame({ id: 2, opponent: "AnotherOpponent", gameType: "rapid" });
  expect(shownCard()).not.toBeInTheDocument();
  expect(opponentOnPanel("AnotherOpponent")).toBeInTheDocument();
  expect(lookups()).toEqual([
    ["OpponentName", "white", "blitz"],
    ["AnotherOpponent", "white", "rapid"],
  ]);
});
