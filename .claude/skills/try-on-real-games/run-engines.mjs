import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { engineChecksum, startEngine } from "../../../insights/scripts/engine.js";

const ENGINES = 4;

export async function runEngines(folder) {
  const file = path.join(folder, `engine-${engineChecksum().slice(0, 8)}.json`);
  const known = new Map(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []);
  const engines = await Promise.all(Array.from({ length: ENGINES }, startEngine));
  const free = [...engines];
  const waiting = [];

  return {
    async use(analyse) {
      const engine = free.pop() ?? (await new Promise((resolve) => waiting.push(resolve)));
      try {
        return await analyse({
          async evaluate(fen, nodes) {
            const position = `${nodes} ${fen}`;
            if (!known.has(position)) known.set(position, await engine.evaluate(fen, nodes));
            return known.get(position);
          },
        });
      } finally {
        const next = waiting.shift();
        if (next) next(engine);
        else free.push(engine);
      }
    },
    stop() {
      for (const engine of engines) engine.stop();
      writeFileSync(file, JSON.stringify([...known]));
    },
  };
}
