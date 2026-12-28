import EndingsLegend from "@/shared/components/EndingsLegend.jsx";
import { t } from "@/shared/i18n.js";

export default function EndingsHeading() {
  return (
    <header className="ca_endings__heading">
      <h2>{t("howGamesEnd")}</h2>
      <EndingsLegend />
    </header>
  );
}
