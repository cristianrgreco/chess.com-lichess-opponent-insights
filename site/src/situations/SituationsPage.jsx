import { createGame } from "@insights/game.js";
import { encodeGame } from "@insights/handoff.js";
import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { useText } from "@/hooks/useText.js";
import { SITUATIONS } from "@/situations/situations.js";
import games from "../../../insights/tests/fixtures/games.json";

const examples = SITUATIONS.map(({ title, id, card }) => {
  const { moves, ratings, ...game } = games.find((candidate) => candidate.id === id);
  return {
    title,
    isFromCard: Boolean(card),
    game: createGame({
      ...game,
      moves: moves.split(" "),
      players: { you: { name: "", rating: ratings.you }, opponent: { name: "", rating: ratings.opponent } },
    }),
  };
});

export default function SituationsPage() {
  const { t } = useText();
  return (
    <div className="situations">
      <h1>{t("situations")}</h1>
      <p>{t("situationsIntro")}</p>
      <ul>
        {examples.map(({ title, game, isFromCard }) => (
          <li key={title}>
            <Link
              className="game-row"
              href={`/${game.site}/${game.id}#${encodeGame(game)}${isFromCard ? "&from=card" : ""}`}
            >
              <Board fen={game.positions.at(-1)} isFlipped={game.side === "black"} label="" />
              <span className="game-row__text">
                <b>{title}</b>
                <small>{t(game.result)}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
