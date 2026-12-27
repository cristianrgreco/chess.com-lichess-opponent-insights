import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import { describeCard } from "@/postgame/describe-hook.js";
import { t } from "@/shared/i18n.js";

export default function ClosedPanelCard({ card, isOpen, onOpen, onClose, onCloseRating }) {
  if (!isOpen) return <CardTab title={describeCard(card).title} onClick={onOpen} />;
  return (
    <section className="ca_chesscom__card ca_chesscom__floating-card" aria-label={t("postgame")}>
      <PostgameCard card={card} site="chesscom" isShort onCloseRating={onCloseRating} />
      <button
        type="button"
        className="ca_chesscom__card-close"
        aria-label={t("close")}
        title={t("close")}
        onClick={onClose}
      >
        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="m1 1 8 8M9 1 1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </section>
  );
}

function CardTab({ title, onClick }) {
  return (
    <button type="button" className="ca_chesscom__postgame-tab" aria-expanded={false} onClick={onClick}>
      <span>{title}</span>
      <svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true">
        <path
          d="M7 1 1 7l6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
