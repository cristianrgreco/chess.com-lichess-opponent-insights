import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { METRICS, NAMESPACE, recordMetrics } from "@/core/metrics.js";
import { body, widgets } from "../../../dashboard.js";

const FREE = { metrics: 10, dashboards: 3, metricsOnADashboard: 50, alarms: 10 };
const readConfig = (name = "serverless.yml") => readFileSync(new URL(`../../../${name}`, import.meta.url), "utf8");

let written;
beforeEach(() => {
  written = vi.spyOn(process.stdout, "write").mockReturnValue(true);
});
const linesWritten = () => written.mock.calls.map(([line]) => line);

test("stays within CloudWatch's free allowance", () => {
  const drawn = widgets.flatMap(({ properties }) => properties.metrics ?? []);

  expect(Object.keys(METRICS).length).toBeLessThanOrEqual(FREE.metrics);
  expect(new Set(drawn.map((metric) => JSON.stringify(metric.slice(0, -1)))).size).toBeLessThanOrEqual(
    FREE.metricsOnADashboard,
  );
  expect(readConfig().match(/AWS::CloudWatch::Dashboard/g).length).toBeLessThanOrEqual(FREE.dashboards);
  expect(readConfig()).not.toMatch(/detailedMetrics|metrics: true|LoggingLevel|DetailedMetrics/);
});

test("writes one line that CloudWatch reads as metrics without dimensions", () => {
  recordMetrics({ ChesscomLookupTime: 1234, RejectedLookups: 1 });

  const [line] = linesWritten();
  expect(line).toMatch(/^\{.*\}\n$/);
  expect(JSON.parse(line)).toEqual({
    _aws: {
      Timestamp: expect.any(Number),
      CloudWatchMetrics: [
        {
          Namespace: NAMESPACE,
          Dimensions: [[]],
          Metrics: [
            { Name: "ChesscomLookupTime", Unit: "Milliseconds" },
            { Name: "RejectedLookups", Unit: "Count" },
          ],
        },
      ],
    },
    ChesscomLookupTime: 1234,
    RejectedLookups: 1,
  });
});

test("refuses a metric that isn't on the list", () => {
  expect(() => recordMetrics({ "LookupsBy thibault": 1 })).toThrow("Not in METRICS");
  expect(linesWritten()).toEqual([]);
});

test("the dashboard shows every metric, and only ones that exist", () => {
  const shown = widgets
    .flatMap(({ properties }) => properties.metrics ?? [])
    .filter(([namespace]) => namespace === NAMESPACE)
    .map(([, name]) => name);

  expect(new Set(shown)).toEqual(new Set(Object.keys(METRICS)));
  expect(JSON.parse(body).widgets).toHaveLength(widgets.length);
  expect(body).not.toMatch(/\d{12}/);
});

test("the alarms watch metrics that exist, and stay within the free allowance", () => {
  const alarms = readConfig("github-deploy.yml")
    .split(/^ {2}(?=\w+:$)/m)
    .filter((resource) => resource.includes("Type: AWS::CloudWatch::Alarm"));
  const read = (alarm, property) => alarm.match(new RegExp(`^ {6}${property}: (.+)$`, "m"))[1];

  expect(alarms.map((alarm) => read(alarm, "MetricName"))).toEqual([
    "ChesscomLookupTime",
    "LichessLookupTime",
    "Visitors",
  ]);
  expect(alarms.length).toBeLessThanOrEqual(FREE.alarms);
  for (const alarm of alarms) {
    expect(METRICS).toHaveProperty(read(alarm, "MetricName"));
    expect(read(alarm, "Namespace")).toEqual(NAMESPACE);
    expect(read(alarm, "TreatMissingData")).toEqual("breaching");
  }
});
