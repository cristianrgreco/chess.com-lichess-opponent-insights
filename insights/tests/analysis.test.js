import { analyseRecorded, readableGames } from "./support/recorded-analysis.js";

const STEPS = ["check", "explain", "dig"];

async function followSteps(id) {
  const updates = [];
  await analyseRecorded(id, { onUpdate: (update) => updates.push(update) });
  const told = updates.findIndex(({ phase }) => phase !== "reading");
  return { steps: updates.slice(0, told).filter(({ step }) => step), later: updates.slice(told) };
}

test("says how far ahead the engine looks after the first read, and never goes back", async () => {
  const seen = new Set();
  for (const { id, positions } of readableGames().slice(0, 25)) {
    const { steps, later } = await followSteps(id);
    const names = [...new Set(steps.map(({ step }) => step))];
    const depths = steps.map(({ movesAhead }) => movesAhead);
    seen.add(names.join(" "));

    expect(names).toEqual(STEPS.filter((step) => names.includes(step)));
    expect(depths).toEqual(depths.toSorted((a, b) => a - b));
    for (const { chances, read, total } of steps)
      expect([chances.length, read, total]).toEqual(Array(3).fill(positions.length));
    expect(later.filter(({ step }) => step)).toEqual([]);
  }
  expect(seen).toContain("check explain dig");
  expect(seen).toContain("check explain");
});

test("says which moves it's checking, each one once", async () => {
  for (const { id, moves } of readableGames().slice(0, 25)) {
    const { steps } = await followSteps(id);
    const checkedAt = (name) => steps.findLast(({ step }) => step === name)?.checking ?? [];

    for (const { checking } of steps) {
      expect(checking.length).toBeGreaterThan(0);
      expect(new Set(checking).size).toEqual(checking.length);
      expect(checking.every((ply) => ply in moves)).toBe(true);
    }
    expect(checkedAt("check").length).toBeLessThanOrEqual(6);
  }
});
