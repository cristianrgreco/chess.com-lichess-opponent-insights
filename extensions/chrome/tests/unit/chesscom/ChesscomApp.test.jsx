import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import { api } from "@/shared";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
  fetchOpponentNotes: vi.fn(),
  saveOpponentNotes: vi.fn(),
}));

vi.mock("react-chartjs-2", () => ({
  Bar: () => <div data-testid="bar-chart" />,
  Scatter: () => <div data-testid="scatter-chart" />,
}));

vi.stubGlobal("chrome", { runtime: { getURL: vi.fn((path) => path) } });

const gameInfo = { user: "me", opponent: "opponent", opponentColour: "white", gameType: "blitz" };
const analytics = {
  performance: {
    lowestRating: 1000,
    highestRating: 1400,
    currentRating: 1200,
    totalNumberOfGames: 60,
    totalNumberOfDisconnects: 3,
    currentLosingStreak: 0,
    currentWinningStreak: 2,
  },
  latestPuzzleRating: { value: 1800 },
  games: {
    stats: {
      numberOfGames: 60,
      win: { mateRate: 0.5, resignRate: 0.5, outOfTimeRate: 0 },
      lose: { mateRate: 1, resignRate: 0, outOfTimeRate: 0 },
    },
    openings: [],
    moveTimes: [],
  },
};

beforeEach(() => {
  vi.useFakeTimers();
  api.fetchUserAnalytics.mockResolvedValue(analytics);
  api.fetchOpponentNotes.mockResolvedValue({ notes: undefined });
});

afterEach(() => {
  vi.useRealTimers();
});

const panel = () => document.querySelector(".ca_chesscom");
const toggle = () => act(async () => document.querySelector(".ca_chesscom__collapse").click());

async function renderApp() {
  render(<ChesscomApp gameInfo={gameInfo} />);
  await act(async () => {});
}

test("fetches analytics for the opponent without an access token", async () => {
  await renderApp();

  expect(api.fetchUserAnalytics).toHaveBeenCalledWith(
    "chesscom",
    "opponent",
    "white",
    "blitz",
    undefined,
    expect.any(AbortSignal),
  );
  expect(screen.getByText("1800")).toBeInTheDocument();
  expect(screen.getByText("5.0%")).toBeInTheDocument();
  expect(screen.getByText("+2")).toBeInTheDocument();
});

test("shows how many games the insights are based on", async () => {
  await renderApp();

  expect(screen.getByText("Based on 60 games")).toBeInTheDocument();
});

test("hides the streak when it is unknown", async () => {
  api.fetchUserAnalytics.mockResolvedValue({
    ...analytics,
    performance: { ...analytics.performance, currentLosingStreak: null, currentWinningStreak: null },
  });
  await renderApp();

  expect(screen.queryByTitle("Streak")).not.toBeInTheDocument();
  expect(screen.getByTitle("Disconnects")).toBeInTheDocument();
});

test("opens when the analytics arrive, then hides itself after 10 seconds", async () => {
  await renderApp();
  expect(panel()).not.toHaveClass("ca_chesscom_invisible");

  await act(async () => vi.advanceTimersByTime(10_000));

  expect(panel()).toHaveClass("ca_chesscom_invisible");
});

test("stays open when opened manually", async () => {
  await renderApp();
  await toggle();
  expect(panel()).toHaveClass("ca_chesscom_invisible");

  await toggle();
  await act(async () => vi.advanceTimersByTime(60_000));

  expect(panel()).not.toHaveClass("ca_chesscom_invisible");
});
