import { moveNumber } from "@insights/board.js";
import { ChancesArea, CheckedMoves } from "@/components/Chart.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";

const DONE = { read: 70, check: 78, explain: 86, dig: 93 };

export function Reading({
  game,
  line = <BlankLine />,
  chances = [],
  focus = null,
  deeper: { step, movesAhead, checking = [] } = {},
}) {
  const { t } = useText();
  const plies = game.moves.length;
  const read = Math.max(0, chances.length - 1);
  const position = focus === null ? read : focus + 1;

  function describeStep() {
    if (!plies) return t("gettingGame", { site: siteName(game.site) });
    if (step) return t("movesAhead", { movesAhead });
    return t("readingMove", { move: moveNumber(Math.max(0, read - 1)), total: Math.ceil(plies / 2) });
  }

  return (
    <GameFrame
      story={
        <>
          {line}
          <h1>{t("reading")}</h1>
          <section className="card">
            <progress max={100} value={DONE[step] ?? (DONE.read * read) / (plies || 1)} aria-label={t("reading")} />
            <p>{describeStep()}</p>
          </section>
        </>
      }
      board={
        <PlayedBoard
          game={game}
          chance={chances[position] ?? chances[read] ?? 50}
          fen={game.positions[position]}
          label={t("board")}
        />
      }
      chart={
        <section className="chances">
          <h2>{t("yourChances")}</h2>
          <ChancesArea chances={chances} plies={plies} label={t("chancesLabel")} />
          <CheckedMoves checking={checking} plies={plies} />
        </section>
      }
    />
  );
}

const BlankLine = () => (
  <p className="game-line sweep" aria-hidden="true">
    <span className="blank" style={{ width: 230, height: "0.8em" }} />
  </p>
);
