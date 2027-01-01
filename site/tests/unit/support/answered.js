import { Chess } from "chess.js";
import { replay } from "@/game/lines.js";
import { showQuiz } from "@/game/puzzle.js";
import { CHECKING, startWhatIf, toldOf, withAnswers } from "@/game/what-if.js";

export const askQuiz = (quiz) => showQuiz({ selected: null, position: quiz.ply }, quiz);

export const withAnswer = (view, move, answer) => withAnswers(view, new Map(toldOf(view).answers).set(move, answer));

export function playMove(game, view, move, question) {
  const asked = withAnswers(startWhatIf(game, view, move, question), toldOf(view).answers);
  return withAnswer(asked, move, CHECKING);
}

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
  return withAnswer(playMove(game, question, move, question), move, {
    status: "answered",
    moment,
    following: reply ? replay(move.fen, [reply]) : [],
  });
}
