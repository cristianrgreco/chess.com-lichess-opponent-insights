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

beforeEach(async () => {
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
  window.history.pushState(null, "", "/game/computer/123");
  await meet("Grook");

  expect(document.querySelector(".ca_chesscom")).not.toBeInTheDocument();
});
