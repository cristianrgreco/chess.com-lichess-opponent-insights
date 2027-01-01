import { spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { Chess } from "../../../insights/node_modules/chess.js/dist/esm/chess.js";
import { toMove } from "../../../insights/src/board.js";
import { winningChance } from "../../../insights/src/chances.js";

const ENGINE = path.resolve(import.meta.dirname, "../../../site/public/engine/stockfish-19-lite-single.js");
const LINE = /depth (\d+) .*multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)$/;
const UCI = /^[a-h][1-8][a-h][1-8][nbrq]?$/;
const MOST_MOVES = 10;

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { nodes: { type: "string", default: "1000000" }, lines: { type: "string", default: "4" } },
});
const [fen, ...moves] = positionals;
if (!fen) throw new Error('Give a position: ask-stockfish.mjs "<fen>" [moves after it, such as Nf3 or g1f3]');

const position = new Chess(fen);
for (const move of moves) position.move(UCI.test(move) ? toMove(move) : move);

const engine = spawn(process.execPath, [ENGINE], { stdio: ["pipe", "pipe", "inherit"] });
const say = (command) => engine.stdin.write(`${command}\n`);
const best = new Map();

createInterface({ input: engine.stdout }).on("line", (line) => {
  if (line === "uciok") {
    say(`setoption name MultiPV value ${options.lines}`);
    say(`position fen ${position.fen()}`);
    say(`go nodes ${options.nodes}`);
  }
  const [, depth, rank, unit, score, pv] = line.match(LINE) ?? [];
  if (depth && !line.includes("bound")) best.set(Number(rank), describe({ depth, unit, score: Number(score), pv }));
  if (line.startsWith("bestmove")) {
    console.log(best.size > 0 ? [...best.values()].join("\n") : "The game is over there");
    engine.kill();
  }
});
say("uci");

function describe({ depth, unit, score, pv }) {
  const chance = winningChance(unit === "cp" ? { cp: score } : { mate: score });
  const value = unit === "cp" ? (score / 100).toFixed(2) : `mate in ${score}`;
  const ahead = new Chess(position.fen());
  const line = pv
    .split(" ")
    .slice(0, MOST_MOVES)
    .map((move) => ahead.move(toMove(move)).san)
    .join(" ");
  return `depth ${depth}  ${value}  ${Math.round(chance)}% for the side to move  ${line}`;
}
