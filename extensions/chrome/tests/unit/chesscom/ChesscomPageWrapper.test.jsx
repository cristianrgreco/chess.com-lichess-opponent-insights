import { act, cleanup, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import * as api from "@/shared/api.js";
import { createAnalytics } from "../analytics.js";
import { createStorageArea } from "../chrome-storage.js";
import { loadPage } from "../page-fixtures.js";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
}));

const { i18n } = chrome;
const page = document.createElement("div");
const isOpen = () => document.querySelector(".ca_chesscom").dataset.open === "true";
const clickHandle = () => act(async () => document.querySelector(".ca_chesscom__handle").click());

async function meet(opponent) {
  await act(async () => {
    page.querySelector(".player-top [data-test-element='user-tagline-username']").textContent = opponent;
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
  render(<ChesscomPageWrapper />);
  await act(async () => {});
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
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
