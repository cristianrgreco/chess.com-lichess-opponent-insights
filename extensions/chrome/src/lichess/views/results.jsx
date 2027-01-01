import { boardFrame, squareOnBoard, toTiles } from "@/lichess/tiles.js";
import Blank from "@/shared/components/Blank.jsx";
import Score from "@/shared/components/Score.jsx";
import ScoreOutline from "@/shared/components/ScoreOutline.jsx";
import { t, tCount } from "@/shared/i18n.js";

function layOut(summary, width) {
  const board = boardFrame(width);
  return {
    board,
    tiles: toTiles(summary.results.map((tone, i) => ({ ...squareOnBoard(board, i), tone }))),
    reveal: "squares",
  };
}

function outline(width) {
  return { board: boardFrame(width), tiles: [] };
}

function Labels({ summary, width, opponentColour }) {
  return (
    <BesideBoard width={width}>
      <small>{summary.games === 0 ? t("noGames") : tCount("lastGames", summary.games)}</small>
      <Score summary={summary} opponentColour={opponentColour} />
    </BesideBoard>
  );
}

function OutlineLabels({ width, opponentColour }) {
  return (
    <BesideBoard width={width}>
      <small>
        <Blank width={74} />
      </small>
      <ScoreOutline opponentColour={opponentColour} />
    </BesideBoard>
  );
}

function BesideBoard({ width, children }) {
  const { text, hasStreakBelow } = boardFrame(width);
  return (
    <div
      className={`ca_beside_board ${hasStreakBelow ? "ca_beside_board--above_streak" : ""}`}
      style={{ ...text, "--ca-text-left": `${text.left}px` }}
    >
      <div>{children}</div>
    </div>
  );
}

export default {
  key: "RESULTS",
  label: t("results"),
  insight: "results",
  hasSomethingToShow: () => true,
  layOut,
  outline,
  Labels,
  OutlineLabels,
};
