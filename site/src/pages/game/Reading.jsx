import { moveNumber } from "@insights/board.js";
import { ChancesArea, CheckedMoves } from "@/components/Chart.jsx";
import { GameFrame } from "@/components/GameFrame.jsx";
import { PlayedBoard } from "@/components/PlayedBoard.jsx";
import { useGliding } from "@/hooks/useGliding.js";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";
import "./Reading.css";

const FIRST_READ = 0.7;
const MILLION = 1_000_000;

export function Reading({
  game,
  line = <BlankLine />,
  chances = [],
  focus = null,
  deeper: { step, movesAhead, checking = [], checked = [], looked, toLook, done } = {},
}) {
  const { t } = useText();
  const plies = game.moves.length;
  const read = Math.max(0, chances.length - 1);
  const checkedMove = step && step !== "check" ? checking[0] : null;
  const position = (focus ?? checkedMove ?? read - 1) + 1;

  function describeStep() {
    if (!plies) return t("gettingGame", { site: siteName(game.site) });
    if (checkedMove !== null) return t("moveAhead", { move: moveNumber(checkedMove), movesAhead });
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
            <Progress
              label={t("reading")}
              value={step ? FIRST_READ + (1 - FIRST_READ) * done : (FIRST_READ * read) / (plies || 1)}
            />
            <div className="reading__step">
              <p>{describeStep()}</p>
              {step && <LookedAt key={`${step} ${checking[0]}`} looked={looked} toLook={toLook} />}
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
          <CheckedMoves checking={checking} checked={checked} plies={plies} />
        </section>
      }
    />
  );
}

const Progress = ({ value, label }) => <progress max={1} value={useGliding(value)} aria-label={label} />;

function LookedAt({ looked, toLook }) {
  const { t, language } = useText();
  const inMillions = (positions, digits) =>
    new Intl.NumberFormat(language.locale, { minimumFractionDigits: digits, maximumFractionDigits: 2 }).format(
      positions / MILLION,
    );
  return (
    <p className="reading__positions">
      {t("lookedAt", { looked: inMillions(useGliding(looked, 0), 2), toLook: inMillions(toLook, 0) })}
    </p>
  );
}

const BlankLine = () => (
  <p className="game-line sweep" aria-hidden="true">
    <span className="blank" style={{ width: 230, height: "0.8em" }} />
  </p>
);
