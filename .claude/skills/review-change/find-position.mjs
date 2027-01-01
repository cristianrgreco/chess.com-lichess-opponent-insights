import { fromChesscom } from "../../../insights/src/parsers/chesscom.js";
import { fromLichess } from "../../../insights/src/parsers/lichess.js";
import { readLevel } from "./find-four-players.mjs";

const [folder, level, id, move] = process.argv.slice(2);
const [, number, letter] = move?.match(/^(\d+)([wb])$/) ?? [];
if (!number)
  throw new Error("Give the folder, the level, the game's id and a move: 15w for White's 15th, 15b for Black's");

const { site, username, answers } = readLevel(folder, level);
const game = readPlayed().find((played) => played?.id === id);
if (!game) throw new Error(`${level} has no game ${id}: the id is the last part of its address on the website`);
const ply = (Number(number) - 1) * 2 + (letter === "b" ? 1 : 0);
if (!game.moves[ply]) throw new Error(`That game ended after ${Math.ceil(game.moves.length / 2)} moves`);

console.log(`The player has ${game.side}. Before ${move}:\n${game.positions[ply]}\nThen ${game.moves[ply].san}:`);
console.log(game.positions[ply + 1]);

function readPlayed() {
  const bodies = Object.values(answers);
  if (site === "chesscom") {
    return bodies.flatMap((body) => JSON.parse(body).games ?? []).map((json) => fromChesscom(json, username));
  }
  const lines = bodies.flatMap((body) => body.split("\n")).filter(Boolean);
  return lines.map((line) => fromLichess(JSON.parse(line), { username }));
}
