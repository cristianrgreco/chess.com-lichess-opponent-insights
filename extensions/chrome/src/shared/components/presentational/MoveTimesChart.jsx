import { useContext, useMemo } from "react";
import { Scatter } from "react-chartjs-2";
import { PageStylesContext, ChartPlaceholder } from "@/shared";

export default function MoveTimesChart({ isLoading, userAnalytics, height = 110 }) {
  const pageStyles = useContext(PageStylesContext);
  const graph = useMemo(
    () => (isLoading ? null : calculateGraphData(userAnalytics.games.moveTimes, pageStyles)),
    [isLoading, userAnalytics, pageStyles],
  );

  if (!graph) {
    return <ChartPlaceholder height={height} />;
  }

  const { data, options } = graph;
  return <Scatter height={height} data={data} options={options} />;
}

function calculateGraphData(moveTimes, { fontColour }) {
  const allMoveTimes = moveTimes.flat();
  // Leave the axes to auto-scale when there are no move times (e.g. games without clocks)
  const maxMoveTimeLabel = allMoveTimes.length
    ? Math.max(...allMoveTimes.map(([timeRemaining]) => timeRemaining))
    : undefined;
  const maxMoveTimeValue = allMoveTimes.length
    ? Math.max(...allMoveTimes.map(([, timeTaken]) => timeTaken))
    : undefined;

  const data = {
    datasets: moveTimes.map((moveTimesList, i) => ({
      label: `Game ${i + 1}`,
      data: moveTimesList.map(([x, y]) => ({ x, y })),
      pointRadius: 1,
    })),
  };

  const options = {
    maintainAspectRatio: true,
    responsive: false,
    scales: {
      x: {
        title: {
          display: true,
          text: "Time Remaining",
          color: fontColour,
        },
        ticks: {
          color: fontColour,
          callback: formatSeconds,
        },
        max: maxMoveTimeLabel,
        reverse: true,
      },
      y: {
        title: {
          display: true,
          text: "Time Taken",
          color: fontColour,
        },
        ticks: {
          color: fontColour,
          callback: formatSeconds,
        },
        max: maxMoveTimeValue,
      },
    },
    plugins: {
      datalabels: {
        labels: {
          opacity: 0,
        },
      },
      title: {
        display: false,
        text: "Move Times",
        color: fontColour,
      },
      legend: {
        display: false,
        labels: {
          color: fontColour,
        },
      },
      tooltip: {
        enabled: false,
      },
    },
  };

  return { data, options };
}

// Whole seconds, or tenths when the axis spans only a few seconds (e.g. UltraBullet moves), e.g. "10s", "0.5s"
function formatSeconds(seconds, _, ticks) {
  const largest = Math.max(...ticks.map((tick) => tick.value));
  return `${largest < 10 ? Number(seconds.toFixed(1)) : seconds.toFixed(0)}s`;
}
