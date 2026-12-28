import { describeCard } from "@/postgame/describe-hook.js";
import { t } from "@/shared/i18n.js";

export default function CardAnnouncement({ card }) {
  return (
    <p className="ca_visually_hidden" aria-live="polite">
      {card && (card.isReading ? t("postgameReading") : describeCard(card).title)}
    </p>
  );
}
