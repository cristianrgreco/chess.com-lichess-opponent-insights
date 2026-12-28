import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import PassingButton from "@/shared/components/PassingButton.jsx";
import { t } from "@/shared/i18n.js";

export default function FloatingCard({ card, onClose }) {
  return (
    <section className="ca_chesscom__card ca_chesscom__floating-card" aria-label={t("postgame")}>
      <PostgameCard card={card} site="chesscom" />
      <PassingButton className="ca_chesscom__card-close" aria-label={t("close")} title={t("close")} onClick={onClose}>
        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="m1 1 8 8M9 1 1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </PassingButton>
    </section>
  );
}
