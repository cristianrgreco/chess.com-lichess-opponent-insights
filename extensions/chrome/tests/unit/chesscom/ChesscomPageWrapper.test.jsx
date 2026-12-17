import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import ChesscomPageWrapper from "@/chesscom/ChesscomPageWrapper.jsx";
import { api } from "@/shared";
import { createAnalytics } from "../analytics.js";
import { loadPage } from "../page-fixtures.js";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
}));

const page = document.createElement("div");
const isOpen = () => document.querySelector(".ca_chesscom").dataset.open === "true";
const clickHandle = () => act(async () => document.querySelector(".ca_chesscom__handle").click());

async function meet(opponent) {
  await act(async () => {
    page.querySelector(".player-top [data-test-element='user-tagline-username']").textContent = opponent;
  });
}

beforeEach(async () => {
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

test("stays open while the next opponent loads if it was opened by hand", async () => {
  await clickHandle();
  await clickHandle();
  api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));

  await meet("AnotherOpponent");

  expect(screen.getByRole("heading", { name: "AnotherOpponent" })).toBeInTheDocument();
  expect(screen.getByText("Looking up their games")).toBeInTheDocument();
  expect(isOpen()).toEqual(true);
});

test("opens for the next opponent even if it was closed by hand", async () => {
  await clickHandle();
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
