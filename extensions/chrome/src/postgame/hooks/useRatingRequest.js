import { useState } from "react";
import { saveRatingRequestClosed } from "@/postgame/rating-request.js";

export default function useRatingRequest(card) {
  const [closedCard, setClosedCard] = useState(null);

  function closeRatingRequest() {
    setClosedCard(card);
    saveRatingRequestClosed();
  }

  return { asksForRating: Boolean(card?.asksForRating) && card !== closedCard, closeRatingRequest };
}
