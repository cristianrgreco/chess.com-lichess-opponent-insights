import { followAnalysis } from "@/offscreen/follow-analysis.js";

const reading = (read, total = 100) => ({ phase: "reading", read, total });
const looking = (step, movesAhead, checking, done, looked = 0) => ({
  ...reading(100),
  step,
  movesAhead,
  checking,
  done,
  looked,
});

function follow(updates) {
  const reports = [];
  const onUpdate = followAnalysis((report) => reports.push(report));
  updates.forEach(onUpdate);
  return reports;
}

test("leaves most of the bar for the moves that are checked after the first read", () => {
  const reports = follow([
    reading(50),
    reading(100),
    looking("check", 7, [8, 20, 31], 0.1),
    looking("explain", 9, [20], 0.6),
  ]);

  expect(reports.map(({ share }) => Number(share.toFixed(2)))).toEqual([0.1, 0.2, 0.28, 0.68]);
});

test("names the move once it looks at the key moves, and how far ahead it looks", () => {
  const reports = follow([
    reading(100),
    looking("check", 7, [38, 14], 0.1),
    looking("explain", 9, [38, 14], 0.3),
    looking("dig", 10, [38, 14], 0.3),
  ]);

  expect(reports.map(({ move, movesAhead }) => [move, movesAhead])).toEqual([
    [null, null],
    [null, 7],
    [20, 9],
    [20, 10],
  ]);
});

test("only reports what moves the bar or changes the text", () => {
  const reports = follow([
    looking("check", 7, [8, 20], 0.2),
    looking("check", 7, [8, 20], 0.201),
    looking("explain", 9, [8], 0.201),
    looking("explain", 9, [8], 0.3),
  ]);

  expect(reports.map(({ movesAhead }) => movesAhead)).toEqual([7, 9, 9]);
});

test("keeps counting positions while the bar hardly moves", () => {
  const reports = follow([
    looking("dig", 10, [8], 0.7, 3_470_000),
    looking("dig", 10, [8], 0.701, 3_475_000),
    looking("dig", 10, [8], 0.702, 3_490_000),
    { phase: "complete" },
  ]);

  expect(reports.map(({ looked }) => looked)).toEqual([3_470_000, 3_490_000, 3_490_000]);
});

test("fills the bar once the story is told, just before the card takes its place", () => {
  const reports = follow([looking("dig", 10, [8], 0.7), { phase: "explaining" }, { phase: "complete" }]);

  expect(reports.map(({ move, share }) => [move, Number(share.toFixed(2))])).toEqual([
    [5, 0.76],
    [5, 1],
  ]);
});
