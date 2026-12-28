import EndingsHeading from "@/chesscom/components/EndingsHeading.jsx";
import ShareBar from "@/chesscom/components/ShareBar.jsx";
import { percent } from "@/shared/format.js";
import { t } from "@/shared/i18n.js";
import { pairEndings } from "@/shared/summary.js";

export default function Endings({ summary }) {
  return (
    <section>
      <EndingsHeading />
      <div className="ca_visually_hidden">{t("endingsOrder")}</div>
      <ul className="ca_endings">
        {pairEndings(summary).map(({ key, label, won, lost }) => (
          <li key={key} className="ca_endings__ending">
            <em>{summary.win ? percent(won.rate) : "–"}</em>
            <ShareBar result="win" share={won.rate} />
            <span>{label}</span>
            <ShareBar result="lose" share={lost.rate} />
            <em>{summary.lose ? percent(lost.rate) : "–"}</em>
          </li>
        ))}
      </ul>
    </section>
  );
}
