import { spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";

const ENGINE = path.resolve(import.meta.dirname, "../../site/public/engine/stockfish-19-lite-single.js");

export async function startEngine() {
  const engine = spawn(process.execPath, [ENGINE]);
  const lines = createInterface({ input: engine.stdout });
  const ask = (command, answer, onLine = () => {}) =>
    new Promise((resolve) => {
      const listener = (line) => {
        onLine(line);
        if (line.startsWith(answer)) {
          lines.off("line", listener);
          resolve(line);
        }
      };
      lines.on("line", listener);
      engine.stdin.write(`${command}\n`);
    });
  await ask("uci", "uciok");

  return {
    async evaluate(fen, nodes) {
      let latest = { cp: 0, mate: null, pv: [] };
      await ask(`ucinewgame\nposition fen ${fen}\ngo nodes ${nodes}`, "bestmove", (line) => {
        latest = parseScore(line) ?? latest;
      });
      return latest;
    },
    stop: () => engine.kill(),
  };
}

function parseScore(line) {
  const [, unit, value] = line.match(/ score (cp|mate) (-?\d+)/) ?? [];
  const [, pv] = line.match(/ pv (.+)$/) ?? [];
  if (!unit || !pv || line.includes("bound")) return null;
  return { cp: unit === "cp" ? Number(value) : null, mate: unit === "mate" ? Number(value) : null, pv: pv.split(" ") };
}
