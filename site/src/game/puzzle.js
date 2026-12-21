import { movesFrom } from "@/game/moments.js";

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

export function describePuzzleBoard({ fen, answer, picked, attempt }) {
  if (!attempt) {
    const targets = picked ? movesFrom(fen, picked).map(({ to }) => to) : [];
    return { fen, marks: { ...(answer && markMove(answer.uci, "on")), ...(picked && { [picked]: "on" }) }, targets };
  }
  const { move, status, isGood, replyUci } = attempt;
  const tone = status === "judged" ? (isGood ? "good" : "bad") : "on";
  return {
    fen: move.fen,
    marks: markMove(move.uci, tone),
    arrows: replyUci && !isGood ? [{ uci: replyUci, tone: "bad" }] : [],
  };
}
