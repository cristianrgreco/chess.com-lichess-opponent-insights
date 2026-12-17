import fs from "node:fs";
import path from "node:path";
import { fetchUserAnalytics } from "@/shared/api.js";

const LOOKUPS = 3;
const MAX_MEDIAN_MS = 8_000;
const REPORT = path.resolve(import.meta.dirname, "..", "..", "test-results", "timings.md");
const rows = [];

afterAll(() => {
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, ["| Site | Lookups (ms) | Median (ms) |", "| --- | --- | --- |", ...rows, ""].join("\n"));
});

test.each([
  ["Chess.com", "chesscom", "Hikaru"],
  ["Lichess", "lichess", "DrNykterstein"],
])("looks up a very active %s player quickly", async (site, platform, username) => {
  const durations = [];
  for (let i = 0; i < LOOKUPS; i++) {
    const started = performance.now();
    await fetchUserAnalytics(platform, username, "white", "blitz");
    durations.push(Math.round(performance.now() - started));
  }
  const median = durations.toSorted((a, b) => a - b)[Math.floor(LOOKUPS / 2)];
  rows.push(`| ${site} | ${durations.join(", ")} | ${median} |`);

  expect(median).toBeLessThan(MAX_MEDIAN_MS);
});
