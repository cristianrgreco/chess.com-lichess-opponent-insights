import { useEffect, useState } from "react";
import { moveNumber } from "@insights/board.js";
import { isMine } from "@insights/game.js";
import { findSwings, wasClose } from "@insights/story.js";
import { ChancesArea } from "@/components/Chart.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { useText } from "@/hooks/useText.js";
import { moveName, siteName } from "@/text/describe.js";

const STANDS_OUT = 15;
const DONE = { read: 70, check: 78, explain: 86, dig: 93 };
const EACH_REASON = 2500;

export function Reading({ game, line = <BlankLine />, chances = [], focus = null, deeper = {} }) {
  const { t } = useText();
  const plies = game.moves.length;
  const read = Math.max(0, chances.length - 1);
  const isRead = plies > 0 && read === plies;
  const position = focus === null ? read : focus + 1;

  return (
    <GameFrame
      story={
        <>
          {line}
          <h1>{t("reading")}</h1>
          <section className="card">
            <progress
              max={100}
              value={isRead ? (DONE[deeper.step] ?? DONE.read) : (DONE.read * read) / (plies || 1)}
              aria-label={t("reading")}
            />
            <div className="card__text">
              {isRead ? (
                <LookingDeeper {...deeper} isClose={wasClose(chances)} />
              ) : (
                <FirstRead game={game} read={read} chances={chances} />
              )}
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

function FirstRead({ game, read, chances }) {
  const { t } = useText();
  const plies = game.moves.length;
  const [biggest] = findSwings(chances)
    .filter(({ ply, change }) => (isMine(game, ply) ? -change : change) >= STANDS_OUT)
    .toSorted((a, b) => Math.abs(b.change) - Math.abs(a.change));

  return (
    <>
      <p>
        {plies
          ? t("readingMove", { move: moveNumber(Math.max(0, read - 1)), total: Math.ceil(plies / 2) })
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
        <p>{t("nothingYet")}</p>
      )}
    </>
  );
}

function LookingDeeper({ step, times, isClose }) {
  const { t } = useText();
  if (!step) return <p>{t("explaining")}</p>;
  return (
    <>
      <p>
        <b>{t(step === "dig" && isClose ? "step_digClose" : `step_${step}`)}</b>
      </p>
      <p>{step === "dig" ? <WhyDigging times={times} /> : t(`stepWhy_${step}`, { times })}</p>
    </>
  );
}

function WhyDigging({ times }) {
  const { t } = useText();
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurns((count) => count + 1), EACH_REASON);
    return () => clearInterval(timer);
  }, []);
  return turns % 2 === 0 ? t("stepWhy_dig", { times }) : t("stepWhy_digAgree");
}
