import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import ChesscomApp from "@/chesscom/ChesscomApp.jsx";
import * as api from "@/shared/api.js";
import { createAnalytics, createAnalyticsWithoutGames, createOpening } from "../../analytics.js";

vi.mock("@/shared/api", () => ({
  fetchUserAnalytics: vi.fn(),
}));

const gameInfo = { user: "me", opponent: "opponent", opponentColour: "white", gameType: "blitz" };
const NO_RATINGS = { lowestRating: null, highestRating: null, highestRatingDateTime: null, currentRating: null };
const NO_STREAK = { currentLosingStreak: null, currentWinningStreak: null, tilt: false };

beforeEach(() => {
  api.fetchUserAnalytics.mockResolvedValue(createAnalytics());
});

const panel = () => document.querySelector(".ca_chesscom");
const isOpen = () => panel().dataset.open === "true";
const handle = () => document.querySelector(".ca_chesscom__handle");
const clickHandle = () => act(async () => handle().click());

async function renderApp(props) {
  render(<ChesscomApp gameInfo={gameInfo} savedOpen saveOpen={() => {}} {...props} />);
  await act(async () => {});
}

describe("insights", () => {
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
  });

  test("sums up the opponent's recent games", async () => {
    await renderApp();

    expect(screen.getByRole("heading", { name: "opponent" })).toBeInTheDocument();
    expect(screen.getByText("Last 60 blitz games as White")).toBeInTheDocument();
    expect(screen.getByText("50%", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "30 won, 6 drawn, 24 lost" })).toBeInTheDocument();
    expect(screen.getByText("Won last 2")).toBeInTheDocument();
    expect(screen.getByText("1800")).toBeInTheDocument();
    expect(screen.getByText("5%")).toBeInTheDocument();
  });

  test("draws one square for every game", async () => {
    await renderApp();
    const squares = (result) => document.querySelectorAll(`.ca_results_board .ca_square--${result}`).length;

    expect([squares("win"), squares("draw"), squares("lose")]).toEqual([30, 6, 24]);
  });

  test("draws openings as bars split by result, and endings as shares of the wins and losses", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({
        openings: [
          createOpening("Italian Game", { win: 15, lose: 1 }),
          createOpening("Scotch Game", { win: 1, draw: 1, lose: 1 }),
        ],
        win: { mateRate: 0.25, resignRate: 0.75, outOfTimeRate: 0 },
        lose: { mateRate: 0, resignRate: 0.5, outOfTimeRate: 0.5 },
      }),
    );
    await renderApp();
    const bars = (selector) =>
      Array.from(document.querySelectorAll(selector), ({ children }) =>
        Array.from(children, ({ className, style }) => [
          className.replace("ca_square--", ""),
          style.width || style.flexGrow,
        ]),
      );

    expect(bars(".ca_openings .ca_bar")).toEqual([
      [
        ["win", "15"],
        ["lose", "1"],
      ],
      [
        ["win", "1"],
        ["draw", "1"],
        ["lose", "1"],
      ],
    ]);
    expect(bars(".ca_endings .ca_bar")).toEqual([
      [["win", "25%"]],
      [],
      [["win", "75%"]],
      [["lose", "50%"]],
      [],
      [["lose", "50%"]],
    ]);
  });

  test("lists the variations of each opening, with how often they were played", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({
        openings: [
          createOpening("Sicilian Defense Alapin Variation", { win: 5, lose: 3 }),
          createOpening("Sicilian Defense Closed", { win: 3 }),
          createOpening("Scotch Game", { win: 4 }),
        ],
      }),
    );
    await renderApp();

    const openings = Array.from(document.querySelectorAll(".ca_openings__opening"), ({ textContent }) => textContent);
    expect(openings).toEqual(["Sicilian Defense8/11Alapin×8Closed×3", "Scotch Game4/4"]);
    expect(screen.getByTitle("Alapin ×8, Closed ×3")).toBeInTheDocument();
  });

  test("says how many games the accuracy comes from", async () => {
    await renderApp();

    expect(screen.getByTitle("Average of 20 analysed games")).toHaveTextContent("76%");
  });

  test("shows the result as a fraction when there are only a few games", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({ openings: [createOpening("Italian Game", { win: 1 })] }),
    );
    await renderApp();

    expect(screen.getByText("1/1", { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText("Only 1 recent blitz game as White")).toBeInTheDocument();
    expect(screen.getByText("Too few games to spot a pattern.")).toBeInTheDocument();
  });

  test("says so when there are no games", async () => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalyticsWithoutGames());
    await renderApp({ gameInfo: { ...gameInfo, opponentColour: "black" } });

    expect(screen.getByText("No recent blitz games as Black")).toBeInTheDocument();
    expect(screen.queryByText("What stands out")).not.toBeInTheDocument();
    expect(screen.getByText("1200")).toBeInTheDocument();
  });

  test("shows a dash for unknown ratings, next to everything else", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({ performance: { currentRating: null, highestRating: null }, puzzles: null, accuracy: null }),
    );
    await renderApp();

    const facts = Array.from(document.querySelectorAll(".ca_facts__fact"), ({ textContent }) => textContent);
    expect(facts).toEqual(["Rating–", "Peak–", "Puzzles–", "Accuracy–", "Disconnects5%"]);
    expect(screen.getByText("Last 60 blitz games as White")).toBeInTheDocument();
    expect(screen.getByText("Won last 2")).toBeInTheDocument();
    for (const section of ["What stands out", "Openings", "How games end", "Time per move"]) {
      expect(screen.getByText(section)).toBeInTheDocument();
    }
  });

  test("leaves out the streak when it is unknown", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({ performance: { currentLosingStreak: null, currentWinningStreak: null } }),
    );
    await renderApp();

    expect(screen.queryByText(/last \d/)).not.toBeInTheDocument();
  });

  test.each([
    ["ratings", { performance: NO_RATINGS, puzzles: null }],
    ["streak", { performance: NO_STREAK }],
    ["ratings and streak", { performance: { ...NO_RATINGS, ...NO_STREAK }, puzzles: null }],
    ["ratings, streak and move times", { performance: { ...NO_RATINGS, ...NO_STREAK }, puzzles: null, moveTimes: [] }],
  ])("never shows a missing value as a word, without the %s", async (_, parts) => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalytics(parts));
    await renderApp();

    expect(panel()).toHaveTextContent("Last 60 blitz games as White");
    expect(panel()).not.toHaveTextContent(/null|undefined|NaN/);
  });

  test("points out when the opponent is on tilt", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({ performance: { currentLosingStreak: 4, currentWinningStreak: 0, tilt: true } }),
    );
    await renderApp();

    expect(screen.getByText("Tilt: lost last 4")).toBeInTheDocument();
  });

  test("compares their rating with their peak in what stands out", async () => {
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({ performance: { currentRating: 1200, highestRating: 1400, currentLosingStreak: 2 } }),
    );
    await renderApp();

    expect(document.querySelector(".ca_stands_out p")).toHaveTextContent("Well below their best200 below peak");
  });

  test("leaves the line about their rating out when the peak isn't known", async () => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalytics({ performance: { highestRating: null } }));
    await renderApp();

    expect(screen.queryByText(/draws$/)).not.toBeInTheDocument();
    expect(screen.getByText("Italian Game", { selector: ".ca_insight b" })).toBeInTheDocument();
  });

  test("says which side of the endings is wins, while loading too", async () => {
    let answer;
    api.fetchUserAnalytics.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await renderApp();
    const legend = () =>
      Array.from(document.querySelectorAll(".ca_endings_legend > span"), ({ textContent, firstChild }) => [
        textContent,
        firstChild.className,
      ]);
    const sides = [
      ["wins", "ca_square ca_square--win"],
      ["losses", "ca_square ca_square--lose"],
    ];

    expect(legend()).toEqual(sides);
    await act(async () => answer(createAnalytics()));
    expect(legend()).toEqual(sides);
  });

  test("labels the slowest part of the clock, and says how long a move takes in the others", async () => {
    const moves = (timeLeft, taken) => Array(20).fill([timeLeft, taken]);
    api.fetchUserAnalytics.mockResolvedValue(
      createAnalytics({ moveTimes: [[...moves(300, 1.5), ...moves(250, 5.2), ...moves(200, 3)]] }),
    );
    await renderApp();
    const columns = Array.from(document.querySelectorAll(".ca_clock__column"));

    expect(columns.map(({ textContent }) => textContent)).toEqual(["", "5.2s", ...Array(8).fill("")]);
    expect(columns[0].title).toEqual("5:00 to 4:30 left: typically 1.5s a move");
    expect(columns[2].title).toEqual("");
  });

  test("leaves out the clock when no move times are known", async () => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalytics({ moveTimes: [] }));
    await renderApp();

    expect(screen.getByText("How games end")).toBeInTheDocument();
    expect(screen.queryByText("Time per move")).not.toBeInTheDocument();
  });
});

describe("opening and closing", () => {
  test("stays closed while loading", async () => {
    api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));
    await renderApp();

    expect(isOpen()).toEqual(false);
    expect(document.querySelector(".ca_chesscom__handle-file--waiting")).toBeInTheDocument();
  });

  test("shows that it is loading when opened early", async () => {
    api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));
    await renderApp();
    await clickHandle();

    expect(isOpen()).toEqual(true);
    expect(screen.getByRole("status")).toHaveTextContent("Looking up their games");
  });

  test("outlines every section while loading, with the text that is already known", async () => {
    api.fetchUserAnalytics.mockReturnValue(new Promise(() => {}));
    await renderApp();

    expect(Array.from(document.querySelectorAll("h2"), ({ textContent }) => textContent)).toEqual([
      "What stands out",
      "Openings",
      "How games end",
      "Time per move",
    ]);
    expect(document.querySelector(".ca_endings")).toHaveTextContent("CheckmateResignationOn timeOther");
    expect(screen.getByText("won as White")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  test("leaves nothing of the outline once the analytics arrive", async () => {
    await renderApp();

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(document.querySelectorAll(".ca_blank, .ca_shine, .ca_facts__blank")).toHaveLength(0);
    expect(screen.getByRole("img")).toBeInTheDocument();
  });

  test("opens when the analytics arrive and stays open", async () => {
    vi.useFakeTimers();
    await renderApp();
    expect(isOpen()).toEqual(true);

    await act(async () => vi.advanceTimersByTime(60 * 60_000));
    vi.useRealTimers();

    expect(isOpen()).toEqual(true);
  });

  test("stays closed, with the results on its handle, if it was closed before", async () => {
    await renderApp({ savedOpen: false });

    expect(isOpen()).toEqual(false);
    expect(handle()).toHaveAccessibleName("Show insights about opponent");
    expect(handle()).toHaveAttribute("title", "Show insights about opponent");
    expect(Array.from(document.querySelectorAll(".ca_chesscom__handle-file i"), ({ className }) => className)).toEqual([
      ...Array(4).fill("ca_square--win"),
      "ca_square--draw",
      ...Array(3).fill("ca_square--lose"),
    ]);
  });

  test("only opens for an opponent without games when it's asked to", async () => {
    api.fetchUserAnalytics.mockResolvedValue(createAnalyticsWithoutGames());
    await renderApp();
    expect(isOpen()).toEqual(false);

    await clickHandle();

    expect(isOpen()).toEqual(true);
  });

  test("describes the handle and takes the closed panel out of reach", async () => {
    await renderApp();
    expect(handle()).toHaveAccessibleName("Hide insights about opponent");
    expect(handle()).toHaveAttribute("aria-expanded", "true");

    await clickHandle();

    expect(handle()).toHaveAccessibleName("Show insights about opponent");
    expect(document.querySelector(".ca_chesscom__content")).toHaveAttribute("inert");
  });
});

describe("failing to load", () => {
  test("stays closed but marks the handle", async () => {
    api.fetchUserAnalytics.mockRejectedValue(new Error("Failed"));
    await renderApp();

    expect(isOpen()).toEqual(false);
    expect(document.querySelector(".ca_chesscom__handle-alert")).toBeInTheDocument();
    expect(handle()).toHaveAccessibleName("Show insights about opponent, which failed to load");
  });

  test("loads the analytics when tried again", async () => {
    api.fetchUserAnalytics.mockRejectedValueOnce(new Error("Failed"));
    await renderApp();
    await clickHandle();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t load this opponent’s games.");

    await act(async () => screen.getByRole("button", { name: "Try again" }).click());

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Last 60 blitz games as White")).toBeInTheDocument();
  });

  test("keeps the focus in the panel when the button that had it goes away", async () => {
    api.fetchUserAnalytics.mockRejectedValueOnce(new Error("Failed"));
    await renderApp();
    await clickHandle();
    const button = screen.getByRole("button", { name: "Try again" });
    button.focus();

    await act(async () => button.click());

    expect(panel()).toHaveFocus();
  });
});
