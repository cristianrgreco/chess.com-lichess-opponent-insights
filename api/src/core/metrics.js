export const NAMESPACE = "chess-analytics-prod";

export const METRICS = {
  ChesscomLookupTime: "Milliseconds",
  LichessLookupTime: "Milliseconds",
  ChesscomFailures: "Count",
  LichessFailures: "Count",
  RejectedLookups: "Count",
  Visitors: "None",
  CardsWithStockfish: "None",
  AnalysisTime: "Milliseconds",
  AnalysisFailures: "Count",
  UsefulExplanations: "None",
};

export function recordMetrics(values) {
  const names = Object.keys(values);
  const unknown = names.filter((name) => !(name in METRICS));
  if (unknown.length > 0) throw new Error(`Not in METRICS: ${unknown.join(", ")}`);
  const metrics = names.map((name) => ({ Name: name, Unit: METRICS[name] }));
  const directive = { Namespace: NAMESPACE, Dimensions: [[]], Metrics: metrics };
  const line = { _aws: { Timestamp: Date.now(), CloudWatchMetrics: [directive] }, ...values };
  process.stdout.write(`${JSON.stringify(line)}\n`);
}
