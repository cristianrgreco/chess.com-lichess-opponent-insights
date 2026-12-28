import { useState } from "react";
import { moveNumber } from "@insights/board.js";
import { isMissedMate, toneOf } from "@/game/moments.js";
import { useText } from "@/hooks/useText.js";
import "./MoveList.css";

export function MoveList({ game, analysis, position, onMove }) {
  const { t } = useText();
  const [isOpen, setIsOpen] = useState(false);
  const tones = new Map(
    analysis.moments.map((moment) => [moment.ply, isMissedMate(moment, analysis) ? "mate" : toneOf(moment)]),
  );
  const pairs = Array.from({ length: Math.ceil(game.moves.length / 2) }, (_, i) => game.moves.slice(i * 2, i * 2 + 2));

  return (
    <section className="move-list">
      <div className="move-list__heading">
        <h2>{t("moves")}</h2>
        <button
          type="button"
          className="button button--small"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? t("hideMoves") : t("showMoves", { count: pairs.length })}
        </button>
      </div>
      {isOpen && (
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
      )}
    </section>
  );
}
