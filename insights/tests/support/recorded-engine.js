import { Chess } from "chess.js";
import { opposite, toMove } from "../../src/board.js";

const LINE_LENGTH = { inTheGame: 16, elsewhere: 1 };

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
  if (isElsewhere(name)) return name;
  const [ply, isPassed] = name.split(" ");
  const fen = game.positions[ply];
  return isPassed ? passTurn(fen) : fen;
}

const isElsewhere = (name) => name.includes("/");

export const pack = ({ cp, mate, pv }, name) =>
  [
    mate === null ? cp : `#${mate}`,
    pv.slice(0, isElsewhere(name) ? LINE_LENGTH.elsewhere : LINE_LENGTH.inTheGame).join(" "),
  ].join("|");

export const packGuesses = (guesses) => guesses.map(({ uci, share }) => `${uci} ${(100 * share).toFixed(1)}`).join("|");

const unpackGuesses = (fen, guesses) =>
  guesses.split("|").map((guess) => {
    const [uci, share] = guess.split(" ");
    const { san, after } = new Chess(fen).move(toMove(uci));
    return { uci, san, fen: after, share: Number(share) / 100 };
  });

export const createRecordedPeople = (game, guesses) => async (positions) => {
  const ply = positions.length - 1;
  if (!guesses[ply]) throw new Error(`No recorded guesses for ${game.id} at ply ${ply}. Run "npm run record-games".`);
  return unpackGuesses(positions[ply], guesses[ply]);
};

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
