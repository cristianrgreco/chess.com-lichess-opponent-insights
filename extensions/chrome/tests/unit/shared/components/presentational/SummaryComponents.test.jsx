import { render } from "@testing-library/react";
import { Disconnects, GamesAnalysed, PuzzleRating, Streak } from "@/shared";

const analytics = (performance, latestPuzzleRating) => ({ performance, latestPuzzleRating });

describe("disconnects", () => {
  test("shows a placeholder while loading", () => {
    const { container } = render(<Disconnects userAnalytics={null} />);

    expect(container.firstChild).toHaveTextContent("????");
    expect(container.firstChild).toHaveClass("ca_placeholder_enabled");
  });

  test("shows the percentage of games disconnected", () => {
    const { container } = render(
      <Disconnects userAnalytics={analytics({ totalNumberOfDisconnects: 37, totalNumberOfGames: 9321 })} />,
    );

    expect(container.firstChild).toHaveTextContent("0.4%");
  });

  test("shows NA when there are no games", () => {
    const { container } = render(
      <Disconnects userAnalytics={analytics({ totalNumberOfDisconnects: 0, totalNumberOfGames: 0 })} />,
    );

    expect(container.firstChild).toHaveTextContent("NA");
  });
});

describe("games analysed", () => {
  test("shows a placeholder while loading", () => {
    const { container } = render(<GamesAnalysed userAnalytics={null} />);

    expect(container.firstChild).toHaveClass("ca_placeholder_enabled");
  });

  test.each([
    [0, "Based on 0 games"],
    [1, "Based on 1 game"],
    [60, "Based on 60 games"],
  ])("shows how many games the insights are based on (%i)", (numberOfGames, text) => {
    const { container } = render(<GamesAnalysed userAnalytics={{ games: { stats: { numberOfGames } } }} />);

    expect(container.firstChild).toHaveTextContent(text);
    expect(container.firstChild).not.toHaveClass("ca_placeholder_enabled");
  });
});

describe("puzzle rating", () => {
  test("shows the latest puzzle rating", () => {
    const { container } = render(<PuzzleRating userAnalytics={analytics({}, { value: 2104 })} />);

    expect(container.firstChild).toHaveTextContent("2104");
  });

  test.each([null, {}])("shows NA when there is no puzzle rating (%s)", (latestPuzzleRating) => {
    const { container } = render(<PuzzleRating userAnalytics={analytics({}, latestPuzzleRating)} />);

    expect(container.firstChild).toHaveTextContent("NA");
  });
});

describe("streak", () => {
  test.each([
    [{ currentLosingStreak: 3, currentWinningStreak: 0 }, "-3", "ca_negative"],
    [{ currentLosingStreak: 0, currentWinningStreak: 2 }, "+2", "ca_positive"],
    [{ currentLosingStreak: 0, currentWinningStreak: 0 }, "0", null],
  ])("shows %o as %s", (performance, text, className) => {
    const { container } = render(<Streak userAnalytics={analytics(performance)} />);

    expect(container.firstChild).toHaveTextContent(text);
    if (className) {
      expect(container.firstChild).toHaveClass(className);
    } else {
      expect(container.firstChild).not.toHaveClass("ca_negative", "ca_positive");
    }
  });
});
