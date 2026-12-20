import { useEffect, useRef } from "react";
import { moveNumber } from "@insights/board.js";
import { isMissedMate, toneOf } from "@/game/moments.js";
import { useText } from "@/hooks/useText.js";

export function MoveList({ game, analysis, position, onMove }) {
  const { t } = useText();
  const current = useRef(null);
  const tones = new Map(
    analysis.moments.map((moment) => [moment.ply, isMissedMate(moment, analysis) ? "mate" : toneOf(moment)]),
  );
  const pairs = Array.from({ length: Math.ceil(game.moves.length / 2) }, (_, i) => game.moves.slice(i * 2, i * 2 + 2));

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [position]);

  return (
    <section className="move-list">
      <h2>{t("moves")}</h2>
      <ol>
        {pairs.map((pair, i) => (
          <li key={i}>
            <span className="move-list__number">{moveNumber(i * 2)}.</span>
            {pair.map(({ ply, san }) => {
              const isCurrent = ply + 1 === position;
              const tone = tones.get(ply);
              return (
                <button
                  key={ply}
                  ref={isCurrent ? current : null}
                  type="button"
                  className={["move-list__move", tone && `move-list__move--${tone}`].filter(Boolean).join(" ")}
                  aria-current={isCurrent ? "step" : undefined}
                  onClick={() => onMove(ply + 1)}
                >
                  {san}
                </button>
              );
            })}
          </li>
        ))}
      </ol>
    </section>
  );
}
