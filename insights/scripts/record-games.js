import { writeFileSync } from "node:fs";
import os from "node:os";
import { analyseGame } from "../src/analysis.js";
import { likeliest } from "../src/at-your-level.js";
import { ENGINE_ANSWERS, PEOPLES_GUESSES, readGames, toGame } from "../tests/support/games.js";
import { nameOf, pack, packGuesses } from "../tests/support/recorded-engine.js";
import { engineChecksum, startEngine } from "./engine.js";
import { askPeople } from "./people.js";

const ENGINES = Math.max(1, Math.floor(os.availableParallelism() / 2));

const waiting = readGames()
  .filter(({ recorded }) => recorded)
  .map(toGame);
const recordings = {};
const guessed = {};

async function recordGames() {
  const engine = await startEngine();
  for (let game = waiting.shift(); game; game = waiting.shift()) {
    const answers = {};
    const guesses = {};
    const people = askPeople(game);
    const known = new Map();
    async function ask(fen, nodes) {
      const answer = await engine.evaluate(fen, nodes);
      const name = nameOf(game, fen);
      (answers[nodes] ??= {})[name] = pack(answer, name);
      return answer;
    }
    function evaluate(fen, nodes) {
      const question = `${nodes} ${fen}`;
      if (!known.has(question)) known.set(question, ask(fen, nodes));
      return known.get(question);
    }
    async function guessMoves(positions) {
      const likely = likeliest(await people(positions));
      guesses[positions.length - 1] = packGuesses(likely);
      return likely;
    }
    await analyseGame(game, { evaluate }, { guessMoves: people && guessMoves });
    await analyseGame(game, { evaluate });
    recordings[game.id] = answers;
    guessed[game.id] = guesses;
    console.log(`Recorded ${game.id}, ${waiting.length} left`);
  }
  engine.stop();
}

await Promise.all(Array.from({ length: ENGINES }, recordGames));
const inOrder = (recorded) => Object.entries(recorded).toSorted(([a], [b]) => a.localeCompare(b));
writeFileSync(
  ENGINE_ANSWERS,
  JSON.stringify(Object.fromEntries([["engine", engineChecksum()], ...inOrder(recordings)])),
);
writeFileSync(PEOPLES_GUESSES, JSON.stringify(Object.fromEntries(inOrder(guessed))));
