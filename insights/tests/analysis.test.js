import { NODES } from "../src/analysis.js";
import { analyseRecorded, readableGames } from "./support/recorded-analysis.js";

const LOOKED_AT = { check: NODES.recheck, explain: NODES.reason, dig: NODES.settle };

async function followSteps(id) {
  const updates = [];
  await analyseRecorded(id, { onUpdate: (update) => updates.push(update) });
  const told = updates.findIndex(({ phase }) => phase !== "reading");
  return { steps: updates.slice(0, told).filter(({ step }) => step), later: updates.slice(told) };
}

test("says what the engine is doing after the first read, one step at a time and never back", async () => {
  const seen = new Set();
  for (const { id, positions } of readableGames().slice(0, 25)) {
    const { steps, later } = await followSteps(id);
    const names = steps.map(({ step }) => step);
    seen.add(names.join(" "));

    expect(names).toEqual(["check", "explain", "dig"].filter((step) => names.includes(step)));
    for (const { chances, read, total } of steps)
      expect([chances.length, read, total]).toEqual(Array(3).fill(positions.length));
    expect(later.filter(({ step }) => step)).toEqual([]);
    for (const { step, times } of steps) expect(times * NODES.read).toEqual(LOOKED_AT[step]);
  }
  expect(seen).toContain("check explain dig");
  expect(seen).toContain("check explain");
});
