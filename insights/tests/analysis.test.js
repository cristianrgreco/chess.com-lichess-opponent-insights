import { analyseGame, NODES } from "../src/analysis.js";
import { readAnswers } from "./support/games.js";
import { readableGames } from "./support/recorded-analysis.js";
import { createRecordedEngine } from "./support/recorded-engine.js";

const STEPS = ["check", "explain", "dig"];
const LOOKED_AT = { check: NODES.recheck, explain: NODES.reason, dig: NODES.settle };
const ANSWERS = readAnswers();

function createReportingEngine(game) {
  const recorded = createRecordedEngine(game, ANSWERS[game.id]);
  return {
    evaluate(fen, nodes, onLooked = () => {}) {
      for (const share of [0.001, 0.25, 0.75, 1.1]) onLooked(nodes * share);
      return recorded.evaluate(fen, nodes);
    },
  };
}

async function followAnalysis(game) {
  const updates = [];
  await analyseGame(game, createReportingEngine(game), { onUpdate: (update) => updates.push(update) });
  const told = updates.findIndex(({ phase }) => phase !== "reading");
  return { steps: updates.slice(0, told).filter(({ step }) => step), later: updates.slice(told) };
}

const GAMES = readableGames().slice(0, 25);
const isSorted = (numbers) => numbers.every((number, i) => i === 0 || number >= numbers[i - 1]);

test("only ever moves forward after the first read, and isn't done before the story", async () => {
  const seen = new Set();
  for (const game of GAMES) {
    const { steps, later } = await followAnalysis(game);
    const done = steps.map((step) => step.done);
    steps.forEach(({ step }) => seen.add(step));

    expect(isSorted(done)).toBe(true);
    expect(done.every((share) => share >= 0 && share < 1)).toBe(true);
    for (const { chances, read, total } of steps)
      expect([chances.length, read, total]).toEqual(Array(3).fill(game.positions.length));
    expect(later.filter(({ step }) => step)).toEqual([]);
  }
  expect([...seen].toSorted()).toEqual(STEPS.toSorted());
});

test("counts the positions that the engine has looked at, out of those it was asked for", async () => {
  for (const game of GAMES) {
    const { steps } = await followAnalysis(game);

    for (const { step, looked, toLook } of steps) {
      expect(looked).toBeGreaterThanOrEqual(0);
      expect(looked).toBeLessThanOrEqual(toLook);
      expect(toLook % LOOKED_AT[step]).toEqual(0);
    }
    expect(steps.some(({ looked, toLook }) => looked > 0 && looked < toLook)).toBe(true);
  }
});

test("says which moves it's checking, and which it has finished with", async () => {
  let mostChecked = 0;
  for (const game of GAMES) {
    const { steps } = await followAnalysis(game);

    for (const { step, checking, checked } of steps) {
      const plies = [...checked, ...checking];
      expect(checking.length).toBeGreaterThan(0);
      expect(new Set(plies).size).toEqual(plies.length);
      expect(plies.every((ply) => ply in game.moves)).toBe(true);
      if (step === "check") expect(checked).toEqual([]);
      mostChecked = Math.max(mostChecked, checked.length);
    }
  }
  expect(mostChecked).toBeGreaterThan(0);
});
