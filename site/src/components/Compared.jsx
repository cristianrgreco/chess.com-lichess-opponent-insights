import { speedOf } from "@insights/clocks.js";
import { gameKeyOf } from "@/storage/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { useSeen } from "@/hooks/useSeen.js";
import { useText } from "@/hooks/useText.js";
import { siteName } from "@/text/describe.js";
import "./Compared.css";

const FEWEST = 8;
const MOST = 30;
const CLEAR_DIFFERENCE = 3;

const middleOf = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

function judge(accuracy, usual) {
  if (accuracy >= usual + CLEAR_DIFFERENCE) return "better";
  return accuracy <= usual - CLEAR_DIFFERENCE ? "worse" : "same";
}

export function Compared({ game, accuracy }) {
  const { t } = useText();
  const { games, storyOf } = useLibrary();
  const speed = speedOf(game.site, game.timeControl);
  const seen = useSeen("seeCompared");
  const others = games
    .filter((other) => other.site === game.site && speedOf(other.site, other.timeControl) === speed)
    .filter((other) => gameKeyOf(other) !== gameKeyOf(game))
    .map((other) => storyOf(other)?.accuracy)
    .filter((other) => other && other.you !== null && other.opponent !== null)
    .slice(0, MOST);
  if (!speed || others.length < FEWEST || accuracy.you === null || accuracy.opponent === null) return null;

  const usual = (side) => middleOf(others.map((other) => other[side]));

  return (
    <section className="compared" ref={seen}>
      <h2>{t(`compared_${judge(accuracy.you, usual("you"))}`)}</h2>
      <p>
        {t("compared_you", {
          accuracy: accuracy.you,
          usual: usual("you"),
          count: others.length,
          speed: t(`speed_${speed}`).toLowerCase(),
          site: siteName(game.site),
        })}
      </p>
      <DotStrip
        accuracies={others.map(({ you }) => you)}
        accuracy={accuracy.you}
        isGood={accuracy.you >= usual("you")}
      />
      <p>{t("compared_opponent", { accuracy: accuracy.opponent, usual: usual("opponent") })}</p>
    </section>
  );
}

function DotStrip({ accuracies, accuracy, isGood }) {
  const lowest = Math.floor((Math.min(accuracy, ...accuracies) - 2) / 10) * 10;
  const at = (value) => `${((value - lowest) / (100 - lowest)) * 100}%`;
  return (
    <div className="dots__strip" aria-hidden="true">
      {accuracies.map((value, i) => (
        <span key={i} className="dots__dot" style={{ left: at(value) }} />
      ))}
      <span
        className={`dots__dot dots__dot--this ${isGood ? "" : "dots__dot--below"}`}
        style={{ left: at(accuracy) }}
      />
    </div>
  );
}
