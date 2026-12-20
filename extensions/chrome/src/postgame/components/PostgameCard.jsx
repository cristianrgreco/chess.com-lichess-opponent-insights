import "@/postgame/postgame.css";
import Position from "@/postgame/components/Position.jsx";
import { describeCard } from "@/postgame/describe-hook.js";

const LONGEST_BESIDE_THE_BOARD = 85;

export default function PostgameCard({ card, stacks = "never" }) {
  const { position, side, arrow, address } = card;
  const { title, text, button } = describeCard(card);
  const isStacked = stacks === "always" || (stacks === "when-long" && text.length > LONGEST_BESIDE_THE_BOARD);
  return (
    <div className={`ca_postgame ${isStacked ? "ca_postgame--stacked" : ""}`}>
      <Position fen={position} side={side} arrow={arrow} />
      <h2>{title}</h2>
      <p>{text}</p>
      <a className="ca_button" href={address} target="_blank" rel="noopener">
        <span>{button}</span>
        <svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true">
          <path
            d="M1 6h13M9.5 1.5 14 6l-4.5 4.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </a>
    </div>
  );
}
