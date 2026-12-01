import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { vi } from "vitest";
import { Bar } from "react-chartjs-2";
import { StatsChart, PageStylesContext } from "@/shared";
import { calculateOutcomes } from "@/shared/components/presentational/StatsChart.jsx";

vi.mock("react-chartjs-2", () => ({
  Bar: vi.fn(() => <div data-testid="chart" />),
}));

test("renders a placeholder chart when isLoading is true", () => {
  render(<StatsChart isLoading={true} userAnalytics={null} />);

  const placeholderChart = screen.getByTestId("chart-placeholder");
  expect(placeholderChart).toBeInTheDocument();
  expect(placeholderChart).toHaveClass("ca_placeholder ca_placeholder_enabled");
  expect(placeholderChart).toHaveStyle("height: 90px");
});

test("renders the chart with correct data when not loading", () => {
  const mockAnalytics = {
    games: {
      stats: {
        win: {
          mateRate: 0.5,
          resignRate: 0.3,
          outOfTimeRate: 0.1,
        },
        lose: {
          mateRate: 0.4,
          resignRate: 0.2,
          outOfTimeRate: 0.2,
        },
      },
    },
  };

  const mockContextValue = {
    fontColour: "black",
    successColour: "green",
    errorColour: "red",
  };

  render(
    <PageStylesContext.Provider value={mockContextValue}>
      <StatsChart isLoading={false} userAnalytics={mockAnalytics} />
    </PageStylesContext.Provider>,
  );

  expect(Bar).toHaveBeenCalled();
  const propsPassed = Bar.mock.calls[0][0];

  expect(propsPassed.data).toEqual({
    labels: ["Wins", "Losses"],
    datasets: [
      {
        label: "Mate",
        data: [0.5, 0.4],
        backgroundColor: "green",
      },
      {
        label: "Resign",
        data: [0.3, 0.2],
        backgroundColor: "red",
      },
      {
        label: "Flag",
        data: [0.1, 0.2],
        backgroundColor: "grey",
      },
      {
        label: "Other",
        data: [expect.closeTo(0.1), expect.closeTo(0.2)],
        backgroundColor: "#5e62ab",
      },
    ],
  });

  expect(propsPassed.height).toBe(90);

  expect(propsPassed.options.scales.x.ticks.color).toBe("black");
  expect(propsPassed.options.scales.y.ticks.color).toBe("black");
  expect(propsPassed.options.plugins.legend.labels.color).toBe("black");
});

describe("outcomes", () => {
  test("adds the remainder as other outcomes", () => {
    const outcomes = calculateOutcomes({ mateRate: 0.3, resignRate: 0.55, outOfTimeRate: 0.1 });

    expect(outcomes).toMatchObject({ mate: 0.3, resign: 0.55, flag: 0.1 });
    expect(outcomes.other).toBeCloseTo(0.05);
  });

  test("is empty when there are no games for that outcome", () => {
    expect(calculateOutcomes({ mateRate: null, resignRate: null, outOfTimeRate: null })).toEqual({
      mate: 0,
      resign: 0,
      flag: 0,
      other: 0,
    });
  });

  test("labels round to the nearest percentage", () => {
    const mockAnalytics = {
      games: {
        stats: {
          win: { mateRate: 0.3, resignRate: 0.55, outOfTimeRate: 0.1 },
          lose: { mateRate: 0.15, resignRate: 0.6, outOfTimeRate: 0.2 },
        },
      },
    };
    render(<StatsChart isLoading={false} userAnalytics={mockAnalytics} />);

    const { data, options } = Bar.mock.lastCall[0];
    const labels = data.datasets.map((dataset) =>
      dataset.data.map((value, dataIndex) => options.plugins.datalabels.formatter(value, { dataset, dataIndex })),
    );
    // Mate, Resign, Flag, Other x Wins, Losses: each bar's labels add up to 100
    expect(labels).toEqual([
      ["30", "15"],
      ["55", "60"],
      ["10", "20"],
      ["5", "5"],
    ]);
  });
});
