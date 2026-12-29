import { moveNumber } from "@insights/board.js";
import { shareRead } from "@insights/progress.js";
import { ChancesArea, CheckedMoves } from "@/components/Chart.jsx";
import { Downloaded } from "@/components/Downloaded.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { useDownload, useWholeWait } from "@/hooks/useDownload.js";
import { useGliding } from "@/hooks/useGliding.js";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";
import "./Reading.css";

const MILLION = 1_000_000;
const NOTHING_YET = "\u00a0";

export function Reading({
  game,
  line = <BlankLine />,
  chances = [],
  focus = null,
  deeper: { step, movesAhead, checking = [], checked = [], looked, done, isRead = false } = {},
  needsStockfish = false,
}) {
  const { t } = useText();
  const plies = game.moves.length;
  const read = Math.max(0, chances.length - 1);
  const checkedMove = step && step !== "check" ? checking[0] : null;
  const position = (focus ?? checkedMove ?? read - 1) + 1;

  const { share, isReady } = useDownload();
  const isDownloading = needsStockfish && share !== null;
  const isStarting = needsStockfish && !isReady && read === 0;
  const ofReading = isRead ? 1 : shareRead({ read, total: plies || 1, step, done });
  const ofWait = useWholeWait(ofReading, { needsStockfish });

  function describeStep() {
    if (!plies) return t("gettingGame", { site: siteName(game.site) });
    if (isDownloading) return t("downloading");
    if (isStarting) return NOTHING_YET;
    if (step) return t("movesAhead", { movesAhead });
    return t("readingMove", { move: moveNumber(Math.max(0, read - 1)), total: Math.ceil(plies / 2) });
  }

  return (
    <GameFrame
      story={
        <>
          {line}
          <h1>{checkedMove === null ? t("reading") : t("checkingMove", { move: moveNumber(checkedMove) })}</h1>
          <section className="card">
            <Progress label={t("reading")} value={ofWait} />
            <div className="reading__step">
              <p>{describeStep()}</p>
              {isDownloading && (
                <p>
                  <Downloaded share={share} />
                </p>
              )}
              {!isDownloading && looked > 0 && <LookedAt looked={looked} />}
            </div>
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
          <ChancesArea chances={chances} plies={plies} side={game.side} label={t("chancesLabel")} />
          <CheckedMoves checking={checking} checked={checked} plies={plies} />
        </section>
      }
    />
  );
}

const Progress = ({ value, label }) => <progress max={1} value={useGliding(value)} aria-label={label} />;

function LookedAt({ looked }) {
  const { t, language } = useText();
  const inMillions = new Intl.NumberFormat(language.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return <p>{t("lookedAt", { looked: inMillions.format(useGliding(looked) / MILLION) })}</p>;
}

const BlankLine = () => (
  <p className="game-line sweep" aria-hidden="true">
    <span className="blank" style={{ width: 230, height: "0.8em" }} />
  </p>
);
