import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import usePostgameCard from "@/chesscom/hooks/usePostgameCard.js";
import * as api from "@/shared/api.js";
import { createAnalytics, createAnalyticsWithoutGames } from "../../analytics.js";
import { createStorageArea } from "../chrome-storage.js";

vi.mock("@/shared/api", () => ({ fetchUserAnalytics: vi.fn() }));
vi.mock("@/chesscom/hooks/usePostgameCard.js", () => ({ default: vi.fn() }));

const GAME = { opponent: "opponent", opponentColour: "white", gameType: "blitz" };
const { i18n } = chrome;
let savedOpen;
let view;

const createCard = (title) => ({
  words: { title, text: "Why", button: "See move 14" },
  position: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
  side: "white",
  played: null,
  arrow: null,
  colours: ["#fff", "#000"],
  address: "https://chessgameinsights.com/chesscom/1",
});

beforeEach(() => {
  vi.stubGlobal("chrome", {
    i18n,
    runtime: { onMessage: { addListener: vi.fn(), removeListener: vi.fn() } },
    storage: { sync: createStorageArea() },
  });
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
});

async function show(card) {
  usePostgameCard.mockReturnValue(card);
  const app = <ChesscomApp gameInfo={GAME} savedOpen={savedOpen} saveOpen={() => {}} />;
  if (view) view.rerender(app);
  else view = render(app);
  await act(async () => {});
}

async function playWith({ panelOpen }, card) {
  view = null;
  savedOpen = panelOpen;
  await show(null);
  await show(card);
}

const floating = () => document.querySelector(".ca_chesscom__floating-card");
const inPanel = () => document.querySelector(".ca_chesscom__content .ca_postgame");
const handle = () => document.querySelector(".ca_chesscom__handle");
const press = (element) => act(async () => element.click());

test("shows the whole card beside a closed panel", async () => {
  await playWith({ panelOpen: false }, createCard("Level until move 14"));

  expect(floating()).not.toBeNull();
  expect(floating()).toHaveTextContent("Level until move 14");
  expect(document.querySelector(".ca_chesscom").dataset.open).toEqual("false");
});

test("leaves the rating links to the panel, so that the card has a single cross", async () => {
  await playWith({ panelOpen: false }, { ...createCard("Level until move 14"), asksForRating: true });

  expect(document.querySelectorAll(".ca_chesscom__content .ca_rating")).toHaveLength(1);
  expect(floating().querySelectorAll("button")).toHaveLength(1);
});

test("shows nothing beside an open panel, while the game is on or while it's being read", async () => {
  await playWith({ panelOpen: true }, createCard("Level until move 14"));
  expect(floating()).toBeNull();

  await playWith({ panelOpen: false }, null);
  expect(floating()).toBeNull();

  await show({ isReading: true });
  expect(floating()).toBeNull();
});

test("shows the card when the opponent's games can't be loaded, because the panel doesn't open then", async () => {
  api.fetchUserAnalytics.mockRejectedValue(new Error("Unavailable"));
  await playWith({ panelOpen: true }, createCard("Level until move 14"));

  expect(floating()).toHaveTextContent("Level until move 14");
});

test("shows the card beside an opponent without games, because the panel doesn't open then either", async () => {
  api.fetchUserAnalytics.mockResolvedValue(createAnalyticsWithoutGames());
  await playWith({ panelOpen: true }, createCard("Level until move 14"));

  expect(floating()).toHaveTextContent("Level until move 14");
});

test("tells a screen reader that the game is being read, then what the card found", async () => {
  const announced = () => document.querySelector(".ca_visually_hidden[aria-live]:not([inert] *)");
  await playWith({ panelOpen: false }, null);
  const line = announced();
  expect(line).toBeEmptyDOMElement();

  await show({ isReading: true });
  expect(line).toHaveTextContent(/^Reading your game$/);

  await show(createCard("Level until move 14"));
  expect(line).toHaveTextContent(/^Level until move 14$/);
  expect(announced()).toBe(line);
});

test("waits for a panel that's about to open", async () => {
  api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));
  await playWith({ panelOpen: true }, createCard("Level until move 14"));

  expect(floating()).toBeNull();
});

test("leaves only the handle when it's closed, with the card still in the panel", async () => {
  await playWith({ panelOpen: false }, createCard("Level until move 14"));

  await press(screen.getByRole("button", { name: "Close" }));
  expect(floating()).toBeNull();

  await press(handle());
  expect(document.querySelector(".ca_chesscom").dataset.open).toEqual("true");
  expect(inPanel()).toHaveTextContent("Level until move 14");

  await press(handle());
  expect(floating()).toBeNull();
});

test("shows the whole card again in the next game and after a reload, even if it was closed", async () => {
  await playWith({ panelOpen: false }, createCard("Level until move 14"));
  await press(screen.getByRole("button", { name: "Close" }));

  await show(null);
  await show(createCard("You missed checkmate"));
  expect(floating()).not.toBeNull();

  await press(screen.getByRole("button", { name: "Close" }));
  expect(floating()).toBeNull();
  view.unmount();
  await playWith({ panelOpen: false }, createCard("You missed checkmate"));
  expect(floating()).not.toBeNull();
});

test("doesn't show a card again that was in the panel when it closed, but shows the next one", async () => {
  await playWith({ panelOpen: true }, createCard("Level until move 14"));

  await press(handle());
  expect(floating()).toBeNull();

  await show(null);
  await show(createCard("You missed checkmate"));
  expect(floating()).not.toBeNull();
});
