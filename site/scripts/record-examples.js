import { writeFileSync } from "node:fs";
import path from "node:path";
import { decodeGame } from "../../insights/src/handoff.js";
import { analyseGame } from "../../insights/src/analysis.js";
import { recordedEngine } from "../../insights/tests/support/recorded-analysis.js";
import { createRememberingEngine } from "../src/engine/remembering-engine.js";
import EXAMPLES from "../src/pages/examples.json" with { type: "json" };

const FOLDER = path.resolve(import.meta.dirname, "../src/library/example-answers");

export function readExample({ address }) {
  const { pathname, hash } = new URL(address, "https://example.com");
  const [, site, id] = pathname.split("/");
  return decodeGame({ site, id, hash });
}

export async function answersFor(game) {
  const engine = createRememberingEngine(recordedEngine(game));
  await analyseGame(game, engine);
  return engine.answers;
}

if (import.meta.main) {
  for (const game of EXAMPLES.map(readExample)) {
    writeFileSync(path.join(FOLDER, `${game.id}.json`), JSON.stringify(await answersFor(game)));
  }
}
