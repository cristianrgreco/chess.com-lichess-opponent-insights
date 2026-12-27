import { followAnalysis } from "@/offscreen/follow-analysis.js";

const reading = (read, total = 100) => ({ phase: "reading", read, total });
const checking = (plies, done, looked = 0) => ({ ...reading(100), checking: plies, done, looked });

function follow(updates) {
  const reports = [];
  const onUpdate = followAnalysis((report) => reports.push(report));
  updates.forEach(onUpdate);
  return reports;
}

test("leaves most of the bar for the moves that are checked after the first read", () => {
  const reports = follow([reading(50), reading(100), checking([8, 20, 31], 0.1), checking([20], 0.6)]);

  expect(reports.map(({ checking, share }) => [checking, Number(share.toFixed(2))])).toEqual([
    [0, 0.1],
    [0, 0.2],
    [3, 0.28],
    [1, 0.68],
  ]);
});

test("only reports what moves the bar or changes the text", () => {
  const reports = follow([checking([8, 20], 0.2), checking([8, 20], 0.201), checking([8], 0.201), checking([8], 0.3)]);

  expect(reports.map(({ checking }) => checking)).toEqual([2, 1, 1]);
});

test("keeps counting positions while the bar hardly moves", () => {
  const reports = follow([
    checking([8], 0.7, 3_470_000),
    checking([8], 0.701, 3_475_000),
    checking([8], 0.702, 3_490_000),
    { phase: "complete" },
  ]);

  expect(reports.map(({ looked }) => looked)).toEqual([3_470_000, 3_490_000, 3_490_000]);
});

test("fills the bar once the story is told, just before the card takes its place", () => {
  const reports = follow([checking([8, 20], 0.7), { phase: "explaining" }, { phase: "complete" }]);

  expect(reports.map(({ checking, share }) => [checking, Number(share.toFixed(2))])).toEqual([
    [2, 0.76],
    [2, 1],
  ]);
});
