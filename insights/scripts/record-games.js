import { writeFileSync } from "node:fs";
import os from "node:os";
import { analyseGame } from "../src/analysis.js";
import { ENGINE_ANSWERS, readGames, toGame } from "../tests/support/games.js";
import { nameOf, pack } from "../tests/support/recorded-engine.js";
import { engineChecksum, startEngine } from "./engine.js";

const ENGINES = Math.max(1, Math.floor(os.availableParallelism() / 2));

const waiting = readGames()
  .filter(({ recorded }) => recorded)
  .map(toGame);
const recordings = {};

async function recordGames() {
  const engine = await startEngine();
  for (let game = waiting.shift(); game; game = waiting.shift()) {
    const answers = {};
    await analyseGame(game, {
      async evaluate(fen, nodes) {
        const answer = await engine.evaluate(fen, nodes);
        (answers[nodes] ??= {})[nameOf(game, fen)] = pack(answer);
        return answer;
      },
    });
    recordings[game.id] = answers;
    console.log(`Recorded ${game.id}, ${waiting.length} left`);
  }
  engine.stop();
}

await Promise.all(Array.from({ length: ENGINES }, recordGames));
const lines = [
  ["engine", engineChecksum()],
  ...Object.entries(recordings).toSorted(([a], [b]) => a.localeCompare(b)),
].map(([name, value]) => `${JSON.stringify(name)}:${JSON.stringify(value)}`);
writeFileSync(ENGINE_ANSWERS, `{\n${lines.join(",\n")}\n}\n`);
