import { opposite } from "../../src/board.js";

const LINE_LENGTH = 16;

function passTurn(fen) {
  const [pieces, turn, castling, , halfmoves, fullmoves] = fen.split(" ");
  return [pieces, opposite(turn), castling, "-", halfmoves, fullmoves].join(" ");
}

export function nameOf(game, fen) {
  const ply = game.positions.indexOf(fen);
  if (ply >= 0) return String(ply);
  const passed = game.positions.findIndex((position) => passTurn(position) === fen);
  return passed >= 0 ? `${passed} passed` : fen;
}

export function positionCalled(game, name) {
  if (name.includes("/")) return name;
  const [ply, isPassed] = name.split(" ");
  const fen = game.positions[ply];
  return isPassed ? passTurn(fen) : fen;
}

export const pack = ({ cp, mate, pv }) =>
  [mate === null ? cp : `#${mate}`, pv.slice(0, LINE_LENGTH).join(" ")].join("|");

export function unpack(answer) {
  const [score, line] = answer.split("|");
  const isMate = score.startsWith("#");
  return {
    cp: isMate ? null : Number(score),
    mate: isMate ? Number(score.slice(1)) : null,
    pv: line ? line.split(" ") : [],
  };
}

export function createRecordedEngine(game, answers) {
  return {
    async evaluate(fen, nodes) {
      const answer = answers[nodes]?.[nameOf(game, fen)];
      if (answer === undefined) {
        throw new Error(`No recorded answer for ${game.id}: ${nodes} nodes at ${fen}. Run "npm run record-games".`);
      }
      return unpack(answer);
    },
  };
}
