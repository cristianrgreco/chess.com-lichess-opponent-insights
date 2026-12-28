import { t } from "@/shared/i18n.js";

const SIDES = { win: "wins", lose: "losses" };

export default function EndingsLegend() {
  return (
    <span className="ca_endings_legend" aria-hidden="true">
      {Object.entries(SIDES).map(([result, label]) => (
        <span key={result}>
          <i className={`ca_square ca_square--${result}`} />
          {t(label)}
        </span>
      ))}
    </span>
  );
}
