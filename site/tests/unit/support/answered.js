import { Chess } from "chess.js";
import { replay } from "@/game/lines.js";
import { showQuiz } from "@/game/puzzle.js";
import { startWhatIf, withAnswer } from "@/game/what-if.js";

export const askQuiz = (quiz) => showQuiz({ selected: null, position: quiz.ply }, quiz);

const firstReply = ({ fen }) => new Chess(fen).moves()[0];

export function answerWith(game, question, move, { chance, reply = firstReply(move) }) {
  const ply = question.quiz.ply + question.step * 2;
  const moment = {
    ply,
    mine: true,
    before: question.quiz.top ?? chance,
    after: chance,
    reason: { kind: "notAMistake" },
  };
  return withAnswer(startWhatIf(game, question, move, question), move, {
    status: "answered",
    moment,
    following: reply ? replay(move.fen, [reply]) : [],
  });
}
