import { moveNumber } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { findSwings } from "@insights/story.js";
import { ChancesArea } from "@/components/Chart.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { useText } from "@/hooks/useText.js";
import { moveName, siteName } from "@/text/describe.js";

const STANDS_OUT = 15;

export function Reading({ game, line = <BlankLine />, chances = [], focus = null }) {
  const { t } = useText();
  const plies = game.moves.length;
  const read = Math.max(0, chances.length - 1);
  const isRead = plies > 0 && read === plies;
  const position = focus === null ? read : focus + 1;
  const [biggest] = findSwings(chances)
    .filter(({ ply, change }) => (isMine(game, ply) ? -change : change) >= STANDS_OUT)
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change));

  return (
    <GameFrame
      story={
        <>
          {line}
          <h1>{t("reading")}</h1>
          <section className="card">
            <progress max={plies || 1} value={read} aria-label={t("reading")} />
            <p>
              {plies
                ? isRead
                  ? t("explaining")
                  : t("readingMove", { move: moveNumber(Math.max(0, read - 1)), total: Math.ceil(plies / 2) })
                : t("gettingGame", { site: siteName(game.site) })}
            </p>
            {biggest ? (
              <div>
                <h2>{t("standsOut")}</h2>
                <p>
                  {t("standsOutText", {
                    move: moveName(game, biggest.ply),
                    before: Math.round(biggest.before),
                    after: Math.round(biggest.after),
                  })}
                </p>
              </div>
            ) : (
              !isRead && <p>{t("nothingYet")}</p>
            )}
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
