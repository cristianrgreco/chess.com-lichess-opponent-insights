import Blank from "@/shared/components/Blank.jsx";
import { t, tSide } from "@/shared/i18n.js";

const RESULT_WIDTHS = [52, 58, 48];

export default function ScoreOutline({ opponentColour }) {
  return (
    <div aria-hidden="true">
      <strong className="ca_score__rate">
        <Blank width="2em" />
      </strong>
      <span className="ca_score__label">{t("wonAs", tSide(opponentColour))}</span>
      <ul className="ca_score__results">
        {RESULT_WIDTHS.map((width) => (
          <li key={width}>
            <i className="ca_square ca_square--blank ca_shine" />
            <Blank width={width} />
          </li>
        ))}
      </ul>
      <p className="ca_streak ca_streak--blank">
        <i className="ca_square ca_square--blank ca_shine" />
        <Blank width={62} />
      </p>
    </div>
  );
}
