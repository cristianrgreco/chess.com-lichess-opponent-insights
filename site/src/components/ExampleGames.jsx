import { decodeGame } from "@insights/handoff.js";
import { ChancesArea } from "@/components/Chart.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { useText } from "@/hooks/useText.js";
import EXAMPLES from "@/pages/examples.json";
import { formatTimeControl, siteName } from "@/text/describe.js";
import "./ExampleGames.css";

const GAMES = EXAMPLES.map(({ address, ...example }) => {
  const [path, hash] = address.split("#");
  const [, site, id] = path.split("/");
  return { ...example, address, game: decodeGame({ site, id, hash }) };
});

export function ExampleGames() {
  const { t, tCount, code } = useText();
  return (
    <section className="example-games">
      <h2>{t("examples")}</h2>
      <ul className="games__list">
        {GAMES.map(({ address, game, headline, why, chances }) => (
          <li key={address}>
            <GameRow game={game} headline={headline[code]} href={address}>
              <span className="game-row__why">{why[code]}</span>
              <span className="game-row__chances" aria-hidden="true">
                <ChancesArea chances={chances} plies={game.moves.length} />
              </span>
              <span className="game-row__details">
                <span>
                  {siteName(game.site)}, {formatTimeControl(game.timeControl)}
                </span>
                <small>{tCount("moveCount", Math.ceil(game.moves.length / 2))}</small>
              </span>
            </GameRow>
          </li>
        ))}
      </ul>
    </section>
  );
}
