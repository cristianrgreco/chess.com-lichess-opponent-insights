import { useState } from "react";
import { saveAskedForRating } from "@/postgame/rating-request.js";

export default function useRatingRequest(card) {
  const [closedCard, setClosedCard] = useState(null);
  if (!card?.asksForRating || card === closedCard) return null;
  return {
    onAsked: saveAskedForRating,
    onClose: () => {
      setClosedCard(card);
      saveAskedForRating();
    },
  };
}
