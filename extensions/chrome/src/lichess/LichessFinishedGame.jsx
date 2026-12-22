import "@/shared/panel.css";
import "./LichessApp.css";
import useLichessAuth, { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import usePostgameCard from "@/lichess/hooks/usePostgameCard.js";
import PostgameCard from "@/postgame/components/PostgameCard.jsx";
import useRatingRequest from "@/postgame/hooks/useRatingRequest.js";
import { locale, t } from "@/shared/i18n.js";

export default function LichessFinishedGame({ user, opponentColour }) {
  const { connection } = useLichessAuth({ user });
  const isSignedOut = connection !== CONNECTION.connected;
  const card = usePostgameCard({ opponentColour, isSignedOut, hasFinished: true });
  const { asksForRating, closeRatingRequest } = useRatingRequest(card);

  return (
    card && (
      <section className="ca_panel ca_lichess ca_lichess--finished" aria-label={t("panelLabel")} lang={locale}>
        <PostgameCard
          card={card}
          site="lichess"
          stacks="always"
          onCloseRating={asksForRating ? closeRatingRequest : null}
        />
      </section>
    )
  );
}
