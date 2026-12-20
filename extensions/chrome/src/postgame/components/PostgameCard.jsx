import "@/postgame/postgame.css";
import Position from "@/postgame/components/Position.jsx";
import { describeHook } from "@/postgame/describe-hook.js";

export default function PostgameCard({ card: { hook, position, side, address }, stacked = false }) {
  const { title, text, button } = describeHook(hook);
  return (
    <div className={`ca_postgame ${stacked ? "ca_postgame--stacked" : ""}`}>
      <Position fen={position} side={side} arrow={hook.arrow} />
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
