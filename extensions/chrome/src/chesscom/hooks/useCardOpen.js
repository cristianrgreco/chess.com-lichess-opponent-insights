import { useEffect, useState } from "react";
import { readStored, store } from "@/shared/storage.js";

const CARD_OPEN = "chesscomCardOpen";

export default function useCardOpen(card) {
  const [keepsOpen, setKeepsOpen] = useState(null);
  const [seenCard, setSeenCard] = useState(null);

  useEffect(() => {
    readStored("local", CARD_OPEN, true).then(setKeepsOpen);
  }, []);

  function keepOpen(value) {
    setKeepsOpen(value);
    store("local", CARD_OPEN, value);
  }

  return {
    isCardOpen: keepsOpen === true && seenCard !== card,
    markCardSeen: () => setSeenCard(card),
    closeCard: () => keepOpen(false),
    openCard() {
      setSeenCard(null);
      keepOpen(true);
    },
  };
}
