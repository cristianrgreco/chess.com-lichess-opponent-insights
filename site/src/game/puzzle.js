import { Chess } from "chess.js";
import { expectedMove, movesFrom } from "@/game/moments.js";

export const startPuzzle = (quiz) => ({
  quiz,
  step: 0,
  fen: quiz.fen,
  answer: null,
  picked: null,
  attempt: null,
  isShown: false,
});

export const markMove = (uci, tone) => ({ [uci.slice(0, 2)]: tone, [uci.slice(2, 4)]: tone });

function uciOf(fen, san) {
  const move = san && new Chess(fen).moves({ verbose: true }).find((legal) => legal.san === san);
  return move ? move.from + move.to : null;
}

export function describePuzzleBoard(view) {
  const { fen, quiz, answer, picked, attempt, isShown } = view;
  if (!attempt) {
    const targets = picked ? movesFrom(fen, picked).map(({ to }) => to) : [];
    const last = answer?.uci ?? quiz.last;
    const shown = isShown && uciOf(fen, expectedMove(view));
    return {
      fen,
      marks: { ...(last && markMove(last, "on")), ...(picked && { [picked]: "on" }) },
      targets,
      arrows: shown ? [{ uci: shown, tone: "good" }] : [],
      isYourTurn: true,
    };
  }
  const { move, status, isGood, replyUci } = attempt;
  const tone = status === "judged" ? (isGood ? "good" : "bad") : "on";
  return {
    fen: move.fen,
    marks: markMove(move.uci, tone),
    arrows: replyUci && !isGood ? [{ uci: replyUci, tone: "bad" }] : [],
    verdict: status === "judged" ? { square: move.uci.slice(2, 4), isGood } : null,
  };
}

export function describeLineBoard({ line, step }) {
  const move = line.moves[step - 1];
  return { fen: move?.fen ?? line.fen, marks: move ? markMove(move.uci, line.tone) : {} };
}
