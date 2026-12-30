import { useText } from "@/hooks/useText.js";
import "./ThenAndNow.css";

const WIDTH = 400;
const HEIGHT = 100;

export function ThenAndNow({ then, now }) {
  const { t } = useText();
  const moves = Math.max(then.length, now.length) - 1;
  const pathOf = (chances) =>
    chances
      .map((chance, i) => `${i === 0 ? "M" : "L"}${((i / moves) * WIDTH).toFixed(1)} ${(HEIGHT - chance).toFixed(1)}`)
      .join("");
  return (
    <figure className="then-and-now">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={t("thenAndNow")}>
        <path className="then-and-now__middle" d={`M0 ${HEIGHT / 2}H${WIDTH}`} />
        <path className="then-and-now__then" d={pathOf(then)} />
        <path className="then-and-now__now" d={pathOf(now)} />
      </svg>
      <figcaption>
        <span className="then-and-now__key then-and-now__key--now">{t("thisTime")}</span>
        <span className="then-and-now__key">{t("inTheGame")}</span>
      </figcaption>
    </figure>
  );
}
