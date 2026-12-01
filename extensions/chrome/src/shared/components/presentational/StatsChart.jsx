import { useContext, useMemo } from "react";
import { Bar } from "react-chartjs-2";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { PageStylesContext, ChartPlaceholder } from "@/shared";

export default function StatsChart({ isLoading, userAnalytics, height = 90 }) {
  const pageStyles = useContext(PageStylesContext);
  const graph = useMemo(
    () => (isLoading ? null : calculateGraphData(userAnalytics.games.stats, pageStyles)),
    [isLoading, userAnalytics, pageStyles],
  );

  if (!graph) {
    return <ChartPlaceholder height={height} />;
  }

  const { data, options } = graph;
  return <Bar height={height} plugins={[ChartDataLabels]} data={data} options={options} />;
}

/*
 * Rates are fractions of the opponent's wins (or losses). They are null when there are no wins (or losses), in which
 * case that bar is left empty.
 */
export function calculateOutcomes({ mateRate, resignRate, outOfTimeRate }) {
  if (mateRate === null || mateRate === undefined) {
    return { mate: 0, resign: 0, flag: 0, other: 0 };
  }
  const known = mateRate + resignRate + outOfTimeRate;
  return { mate: mateRate, resign: resignRate, flag: outOfTimeRate, other: Math.max(0, 1 - known) };
}

function calculateGraphData({ win, lose }, { successColour, errorColour, fontColour }) {
  const { mate: winByMate, resign: winByResign, flag: winByFlag, other: winByOther } = calculateOutcomes(win);
  const { mate: loseByMate, resign: loseByResign, flag: loseByFlag, other: loseByOther } = calculateOutcomes(lose);

  const data = {
    labels: ["Wins", "Losses"],
    datasets: [
      {
        label: "Mate",
        data: [winByMate, loseByMate],
        backgroundColor: successColour,
      },
      {
        label: "Resign",
        data: [winByResign, loseByResign],
        backgroundColor: errorColour,
      },
      {
        label: "Flag",
        data: [winByFlag, loseByFlag],
        backgroundColor: "grey",
      },
      {
        label: "Other",
        data: [winByOther, loseByOther],
        backgroundColor: "#5e62ab",
      },
    ],
  };

  const options = {
    maintainAspectRatio: true,
    responsive: false,
    scaleShowValues: true,
    indexAxis: "y",
    scales: {
      x: {
        stacked: true,
        ticks: {
          autoSkip: false,
          color: fontColour,
          callback: (val) => `${val * 100}%`,
        },
        max: 1,
        title: {
          display: false,
          text: "% Outcome",
          font: {
            size: 12,
          },
          color: fontColour,
        },
      },
      y: {
        stacked: true,
        ticks: {
          autoSkip: false,
          color: fontColour,
        },
      },
    },
    plugins: {
      datalabels: {
        formatter: (value, context) => {
          const percentage = Math.round(context.dataset.data[context.dataIndex] * 100);
          return percentage > 0 ? `${percentage}` : "";
        },
        labels: {
          value: {
            color: "white",
            font: {
              size: 10,
            },
          },
        },
      },
      title: {
        display: false,
        text: "Game Results",
        color: fontColour,
      },
      legend: {
        labels: {
          color: fontColour,
          boxWidth: 12,
          boxHeight: 12,
        },
      },
      tooltip: {
        enabled: false,
        callbacks: {
          label: (tooltipItem) => `${tooltipItem.formattedValue}%`,
        },
      },
    },
  };

  return { data, options };
}
