import GameMarks from "@/chesscom/components/presentational/GameMarks.jsx";
import { percent } from "@/shared/format.js";

export default function Endings({ summary: { win, lose, wins, losses } }) {
  const endings = wins
    .map((won, i) => ({ key: won.key, label: won.label, won, lost: losses[i] }))
    .filter(({ key, won, lost }) => key !== "other" || won.count > 0 || lost.count > 0);

  return (
    <section>
      <h2>How games end</h2>
      <div className="ca_visually_hidden">Share of wins, how the game ended, share of losses</div>
      <ul className="ca_endings">
        {endings.map(({ key, label, won, lost }) => (
          <li key={key} className="ca_endings__ending">
            <em>{win ? percent(won.rate) : "–"}</em>
            <GameMarks counts={{ win: won.count }} />
            <span>{label}</span>
            <GameMarks counts={{ lose: lost.count }} />
            <em>{lose ? percent(lost.rate) : "–"}</em>
          </li>
        ))}
      </ul>
    </section>
  );
}
