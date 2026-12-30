import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";

const ENGINE = path.resolve(import.meta.dirname, "../../site/public/engine/stockfish-19-lite-single.js");

export const engineChecksum = () =>
  createHash("sha256")
    .update(readFileSync(ENGINE.replace(/js$/, "wasm")))
    .digest("hex");

export async function startEngine() {
  const engine = spawn(process.execPath, [ENGINE], { stdio: ["pipe", "pipe", "inherit"] });
  engine.once("exit", (code) => {
    if (code) throw new Error(`The engine stopped with code ${code}`);
  });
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
  let queue = Promise.resolve();

  async function search(fen, nodes) {
    let latest = { cp: 0, mate: null, pv: [] };
    await ask(`ucinewgame\nposition fen ${fen}\ngo nodes ${nodes}`, "bestmove", (line) => {
      latest = parseScore(line) ?? latest;
    });
    return latest;
  }

  async function searchSeveral(fen, nodes, count) {
    const found = [];
    const several = (value) => `setoption name MultiPV value ${value}`;
    await ask(`ucinewgame\n${several(count)}\nposition fen ${fen}\ngo nodes ${nodes}`, "bestmove", (line) => {
      const [, place] = line.match(/ multipv (\d+)/) ?? [];
      const score = place && parseScore(line);
      if (score) found[place - 1] = score;
    });
    engine.stdin.write(`${several(1)}\n`);
    return found.filter(Boolean);
  }

  return {
    evaluate(fen, nodes) {
      queue = queue.then(() => search(fen, nodes));
      return queue;
    },
    rank(fen, nodes, count) {
      queue = queue.then(() => searchSeveral(fen, nodes, count));
      return queue;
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
