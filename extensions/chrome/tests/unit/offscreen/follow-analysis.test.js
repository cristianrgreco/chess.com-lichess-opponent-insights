import { followAnalysis } from "@/offscreen/follow-analysis.js";

const reading = (read, total = 100) => ({ phase: "reading", read, total });
const checking = (plies, done) => ({ ...reading(100), checking: plies, done });

function follow(updates) {
  const reports = [];
  const onUpdate = followAnalysis((report) => reports.push(report));
  updates.forEach(onUpdate);
  return reports;
}

test("leaves most of the bar for the moves that are checked after the first read", () => {
  const reports = follow([reading(50), reading(100), checking([8, 20, 31], 0.1), checking([20], 0.6)]);

  expect(reports.map(({ checking, share }) => [checking, Number(share.toFixed(2))])).toEqual([
    [0, 0.15],
    [0, 0.3],
    [3, 0.37],
    [1, 0.72],
  ]);
});

test("only reports what moves the bar or changes the text", () => {
  const reports = follow([checking([8, 20], 0.2), checking([8, 20], 0.201), checking([8], 0.201), checking([8], 0.3)]);

  expect(reports.map(({ checking }) => checking)).toEqual([2, 1, 1]);
});

test("says nothing once the story is told, because the card takes its place", () => {
  expect(follow([{ phase: "explaining" }, { phase: "complete" }])).toEqual([]);
});
