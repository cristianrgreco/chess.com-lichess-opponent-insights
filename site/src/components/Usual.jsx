import { useEffect, useState } from "react";
import { accuracyOfBoth, readGame } from "@insights/analysis.js";
import { speedOf } from "@insights/clocks.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { readGames } from "@/games/sites.js";
import { useText } from "@/hooks/useText.js";

const COMPARED = 20;
const FEWEST = 8;
const SHORTEST_GAME = 20;

export function Usual({ game, accuracy }) {
  const { t } = useText();
  const [isAsked, setIsAsked] = useState(false);
  const { name } = game.players.opponent;
  const speed = speedOf(game.site, game.timeControl);
  if (!name || !speed || accuracy.opponent === null) return null;

  return (
    <section className="usual">
      <h2>{t("usual")}</h2>
      {isAsked ? (
        <UsualGames game={game} accuracy={accuracy.opponent} name={name} speed={speed} />
      ) : (
        <button type="button" className="button" onClick={() => setIsAsked(true)}>
          {t("usualStart")}
        </button>
      )}
    </section>
  );
}

function UsualGames({ game, accuracy, name, speed }) {
  const { t } = useText();
  const { status, accuracies, total } = useUsualAccuracies(game, name, speed);

  if (status === "failed") return <p>{t("usualFailed")}</p>;
  if (status === "tooFew") return <p>{t("usualTooFew")}</p>;
  if (status === "reading") return <p>{t("usualReading", { read: accuracies.length, total })}</p>;
  const better = accuracies.filter((usual) => usual < accuracy).length;
  return (
    <>
      <p>{t("usualBetter", { player: name, count: better, total: accuracies.length })}</p>
      <DotStrip accuracies={accuracies} accuracy={accuracy} />
    </>
  );
}

function useUsualAccuracies(game, username, speed) {
  const [state, setState] = useState({ status: "reading", accuracies: [], total: COMPARED });

  useEffect(() => {
    const engine = createBrowserEngine();
    let isCurrent = true;
    const update = (next) => isCurrent && setState(next);

    async function compare() {
      const games = await readGames({ site: game.site, username, most: COMPARED + 1, speed });
      const others = games
        .filter(({ id, moves }) => id !== game.id && moves.length >= SHORTEST_GAME)
        .slice(0, COMPARED);
      if (!isCurrent) return;
      if (others.length < FEWEST) return update({ status: "tooFew", accuracies: [], total: others.length });
      const accuracies = [];
      for (const other of others) {
        accuracies.push(accuracyOfBoth(other, await readGame(other, engine)).you);
        update({ status: "reading", accuracies: [...accuracies], total: others.length });
      }
      update({ status: "done", accuracies, total: others.length });
    }
    compare()
      .catch((err) => {
        console.error("Couldn't compare with their usual games", err);
        update({ status: "failed", accuracies: [], total: 0 });
      })
      .finally(() => engine.stop());

    return () => {
      isCurrent = false;
      engine.stop();
    };
  }, [game, username, speed]);

  return state;
}

function DotStrip({ accuracies, accuracy }) {
  const { t } = useText();
  const lowest = Math.floor((Math.min(accuracy, ...accuracies) - 2) / 10) * 10;
  const at = (value) => `${((value - lowest) / (100 - lowest)) * 100}%`;
  const typical = accuracies.toSorted((a, b) => a - b)[Math.floor(accuracies.length / 2)];
  const label = `${t("accuracy", { accuracy })}, ${t("usually", { accuracy: typical })}`;

  return (
    <div className="dots">
      <div className="dots__strip" role="img" aria-label={label}>
        {accuracies.map((value, i) => (
          <span key={i} className="dots__dot" style={{ left: at(value) }} />
        ))}
        <span className="dots__dot dots__dot--this" style={{ left: at(accuracy) }} />
      </div>
      <p className="small">{label}</p>
    </div>
  );
}
