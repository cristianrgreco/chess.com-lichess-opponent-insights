import "@/shared/panel.css";
import "./LichessApp.css";
import { fitCard } from "@/lichess/card-fit.js";
import usePostgameCard from "@/lichess/hooks/usePostgameCard.js";
import useWidth from "@/lichess/hooks/useWidth.js";
import { isSlim } from "@/lichess/tiles.js";
import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import useRatingRequest from "@/postgame/hooks/useRatingRequest.js";
import { locale, t } from "@/shared/i18n.js";

export default function LichessFinishedGame({ opponentColour, firstCard = null }) {
  const card = usePostgameCard({ opponentColour, isSignedOut: false, firstCard, hasFinished: true });

  return card && <FinishedGameCard card={card} />;
}

function FinishedGameCard({ card }) {
  const [ref, width] = useWidth();
  const { asksForRating, closeRatingRequest } = useRatingRequest(card);

  return (
    <section
      className={`ca_panel ca_lichess ca_lichess--finished ${isSlim(width) ? "ca_lichess--slim" : ""}`}
      aria-label={t("panelLabel")}
      lang={locale}
    >
      <div ref={ref}>
        {width > 0 && (
          <PostgameCard
            card={card}
            site="lichess"
            {...fitCard(width)}
            onCloseRating={asksForRating ? closeRatingRequest : null}
          />
        )}
      </div>
    </section>
  );
}
