import { Arrow } from "@/components/Arrow.jsx";
import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { addressOf } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import { describeHeadline, describeOpponent, describeResult } from "@/text/describe.js";
import "./GameRow.css";

const RESULT_TONES = { won: "good", lost: "bad", drew: "" };

export function GameRow({ game, story, mark = null, className = "", note = null, children }) {
  const text = useText();
  const outcome = describeResult(text, game);

  return (
    <Link
      className={["game-row", `game-row--${RESULT_TONES[game.result] || "even"}`, mark && "game-row--viewed", className]
        .filter(Boolean)
        .join(" ")}
      href={addressOf(game)}
    >
      <span className="game-row__board">
        <Board fen={game.positions.at(-1)} isFlipped={game.side === "black"} label="" site={game.site} />
        {mark === "viewed" && <Eye label={text.t("viewed")} />}
        {mark === "finished" && <Check label={text.t("finished")} />}
      </span>
      <span className="game-row__text">
        <b>{story ? describeHeadline(text, game, story) : outcome}</b>
        <span>
          {story && <b className={`game-row__result ${RESULT_TONES[game.result]}`}>{outcome} </b>}
          <span>{describeOpponent(text, game)}</span>
        </span>
        {note && <span className="game-row__note">{note}</span>}
      </span>
      {children}
      <Arrow />
    </Link>
  );
}

const Check = ({ label }) => (
  <svg className="game-row__eye game-row__check" viewBox="0 0 24 24" role="img" aria-label={label}>
    <title>{label}</title>
    <path d="m4.5 12.5 5 5 10-11" />
  </svg>
);

const Eye = ({ label }) => (
  <svg className="game-row__eye" viewBox="0 0 24 24" role="img" aria-label={label}>
    <title>{label}</title>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3.2" />
  </svg>
);
