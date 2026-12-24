import "@/shared/panel.css";
import "./LichessApp.css";
import { fitCard } from "@/lichess/card-fit.js";
import useLichessAuth, { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import usePostgameCard from "@/lichess/hooks/usePostgameCard.js";
import useWidth from "@/lichess/hooks/useWidth.js";
import { isSlim } from "@/lichess/tiles.js";
import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import useRatingRequest from "@/postgame/hooks/useRatingRequest.js";
import { locale, t } from "@/shared/i18n.js";

export default function LichessFinishedGame({ user, opponentColour }) {
  const { connection } = useLichessAuth({ user });
  const isSignedOut = connection !== CONNECTION.connected;
  const card = usePostgameCard({ opponentColour, isSignedOut, hasFinished: true });

  return card && <FinishedGameCard card={card} />;
}

function FinishedGameCard({ card }) {
  const [ref, width] = useWidth();
  const { asksForRating, closeRatingRequest } = useRatingRequest(card);

  return (
    <section
      ref={ref}
      className={`ca_panel ca_lichess ca_lichess--finished ${isSlim(width) ? "ca_lichess--slim" : ""}`}
      aria-label={t("panelLabel")}
      lang={locale}
    >
      {width > 0 && (
        <PostgameCard
          card={card}
          site="lichess"
          {...fitCard(width)}
          onCloseRating={asksForRating ? closeRatingRequest : null}
        />
      )}
    </section>
  );
}
