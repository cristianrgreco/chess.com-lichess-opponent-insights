import { NAMESPACE } from "./src/core/metrics.js";

const REGION = "eu-west-2";
const STACK = "chess-analytics-prod";
const DAY = 86_400;
const HOUR = 3_600;
const HALF = 12;
const THIRD = 8;
const HEIGHT = 6;

const graph = ({ title, metrics, width = HALF, period = DAY, stat = "Sum", isBars = false, unit }) => ({
  type: "metric",
  width,
  height: HEIGHT,
  properties: {
    title,
    region: REGION,
    view: "timeSeries",
    stacked: isBars,
    period,
    stat,
    metrics,
    ...(unit && { yAxis: { left: { min: 0, label: unit, showUnits: false } } }),
  },
});

const ours = (name, label, options = {}) => [NAMESPACE, name, { label, ...options }];
const lambda = (name, label, options = {}) => [
  "AWS/Lambda",
  name,
  "FunctionName",
  `${STACK}-fetchUserAnalytics`,
  { label, ...options },
];
const gateway = (name, label, options = {}) => [
  "AWS/ApiGateway",
  name,
  "ApiName",
  "prod-chess-analytics",
  { label, ...options },
];

const RECEIVE_REPORT = "/aws/lambda/chess-analytics-site-prod-receiveReport";
const table = ({ title, query, width = HALF }) => ({
  type: "log",
  width,
  height: HEIGHT,
  properties: { title, region: REGION, view: "table", query: `SOURCE '${RECEIVE_REPORT}' | ${query}` },
});

const heading = (markdown) => ({ type: "text", width: 24, height: 1, properties: { markdown } });

export const widgets = [
  heading("## Opponent panel"),
  graph({
    title: "Lookups that worked, per day",
    isBars: true,
    stat: "SampleCount",
    metrics: [ours("ChesscomLookupTime", "Chess.com"), ours("LichessLookupTime", "Lichess")],
  }),
  graph({
    title: "Lookups that failed, per day",
    isBars: true,
    metrics: [
      ours("ChesscomFailures", "Chess.com or our API failed"),
      ours("LichessFailures", "Lichess or our API failed"),
      ours("RejectedLookups", "Not a player, or a game type we don't support"),
    ],
  }),
  graph({
    title: "How long lookups take",
    period: HOUR,
    unit: "ms",
    metrics: [
      ours("ChesscomLookupTime", "Chess.com, typical", { stat: "p50" }),
      ours("ChesscomLookupTime", "Chess.com, slowest 5%", { stat: "p95" }),
      ours("LichessLookupTime", "Lichess, typical", { stat: "p50" }),
      ours("LichessLookupTime", "Lichess, slowest 5%", { stat: "p95" }),
    ],
  }),
  graph({
    title: "Requests, tests included, per day",
    metrics: [gateway("Count", "All"), gateway("4XXError", "4XX"), gateway("5XXError", "5XX")],
  }),
  graph({
    title: "Function crashes and throttles, per day",
    width: THIRD,
    metrics: [lambda("Errors", "Crashes"), lambda("Throttles", "Throttles")],
  }),
  graph({
    title: "Functions running at once",
    width: THIRD,
    period: HOUR,
    stat: "Maximum",
    metrics: [lambda("ConcurrentExecutions", "Most at once")],
  }),
  graph({
    title: "Function time",
    width: THIRD,
    period: HOUR,
    unit: "ms",
    metrics: [lambda("Duration", "Typical", { stat: "p50" }), lambda("Duration", "Slowest", { stat: "Maximum" })],
  }),
  heading("## Website"),
  graph({
    title: "Visitors, per day",
    metrics: [ours("Visitors", "All", { stat: "SampleCount" }), ours("Visitors", "New")],
  }),
  table({
    title: "What gets used, by how many visitors a day in total",
    query:
      'filter event = "use" | stats sum(isFirstToday) as visitors, sum(times) as timesUsed by name | sort visitors desc',
  }),
  table({
    title: "Visitors' ratings",
    width: THIRD,
    query: 'filter event = "player" | stats count(*) as visitors by site, rating | sort site, rating',
  }),
  table({
    title: "Where visitors come from",
    width: THIRD,
    query: 'filter event = "visit" | stats count(*) as visitors, sum(isNew) as new by from | sort visitors desc',
  }),
  table({
    title: "Errors",
    width: THIRD,
    query:
      'filter event = "error" | stats count(*) as times, latest(build) as latestBuild by message, where | sort times desc',
  }),
  graph({
    title: "Cards opened, per day",
    isBars: true,
    stat: "SampleCount",
    metrics: [ours("CardsWithStockfish", "Cards opened")],
  }),
  graph({
    title: "Explanations found useful, and cards that Stockfish had read",
    stat: "Average",
    metrics: [
      ours("UsefulExplanations", "Share of answers that were yes"),
      ours("CardsWithStockfish", "Share of cards with Stockfish"),
    ],
  }),
  graph({
    title: "Answers and failed analyses, per day",
    isBars: true,
    metrics: [
      ours("UsefulExplanations", "Answers", { stat: "SampleCount" }),
      ours("AnalysisFailures", "Failed analyses"),
    ],
  }),
  graph({
    title: "How long analysing a game takes",
    unit: "ms",
    metrics: [ours("AnalysisTime", "Typical", { stat: "p50" }), ours("AnalysisTime", "Slowest 10%", { stat: "p90" })],
  }),
];

export const body = JSON.stringify({ start: "-P28D", widgets });
export default () => ({ body });
