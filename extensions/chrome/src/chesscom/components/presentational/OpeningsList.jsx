import GameMarks from "@/chesscom/components/presentational/GameMarks.jsx";
import OpeningName from "@/shared/components/presentational/OpeningName.jsx";
import { regularOpenings } from "@/shared/summary.js";

const MAX_OPENINGS = 6;

export default function OpeningsList({ summary }) {
  return (
    <section>
      <h2>Openings</h2>
      <ul className="ca_openings">
        {regularOpenings(summary)
          .slice(0, MAX_OPENINGS)
          .map((opening) => (
            <li key={opening.label} className="ca_openings__opening">
              <OpeningName opening={opening} />
              <GameMarks counts={opening} />
              <em aria-label={`won ${opening.win} of ${opening.games}`}>
                {opening.win}/{opening.games}
              </em>
            </li>
          ))}
      </ul>
    </section>
  );
}
