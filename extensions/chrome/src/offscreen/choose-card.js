import { moveNumber } from "@insights/board.js";
import { arrowOf, isFound, missesSomething, turnOf } from "@site/game/moments.js";
import { describeDecision, describeHeadline } from "@site/text/describe.js";
import { createText } from "@site/text/index.js";
import { createHookCard, createStoryCard } from "@/postgame/create-card.js";

const CLEARLY_BETTER = 15;
const STILL_FINE = 50;
const TELLING_WITHOUT_A_TURN = ["closeWin", "closeLoss", "hugeThink", "resignedWithTime", "theyThoughtThenLost"];

function isHookWorthShowing(game, analysis) {
  const { hook, chances, story } = analysis;
  if (!hook) return false;
  const { kind, ply, chance } = hook;
  if (kind === "missedMate") return true;
  if (kind === "theyMissedMate") return game.result !== "lost";
  if (kind === "missedPiece") return isBigEnough(chance - chances[ply + 1], ply, analysis);
  if (kind === "theyMissedPiece") return isBigEnough(chances[ply + 1] - chance, ply, analysis);
  if (kind === "clockRanOutAhead") return chances.at(-1) >= STILL_FINE;
  return story.turn === null && story.kind !== "resignedEven" && TELLING_WITHOUT_A_TURN.includes(kind);
}

function isBigEnough(gain, ply, analysis) {
  const turn = turnOf(analysis);
  const isTheStory = !turn || turn.ply === ply || gain >= Math.abs(turn.after - turn.before);
  return gain >= CLEARLY_BETTER && isTheStory;
}

const positionToShow = (turn) => (missesSomething(turn) ? turn.ply : turn.ply + 1);

export function chooseCard(game, analysis, language) {
  if (isHookWorthShowing(game, analysis)) return createHookCard(game, analysis.hook);
  const text = createText(language);
  const turn = turnOf(analysis);
  const position = turn ? positionToShow(turn) : game.positions.length - 1;
  const [reason] = describeDecision(text, game, analysis).sentences;
  return createStoryCard(game, {
    words: {
      title: describeHeadline(text, game, analysis),
      text: reason,
      button: turn && !isFound(game, turn) ? text.t("seeMove", { number: moveNumber(turn.ply) }) : text.t("seeGame"),
    },
    ply: position,
    move: turn?.ply ?? null,
    arrow: turn && arrowOf(game, turn, position),
  });
}
