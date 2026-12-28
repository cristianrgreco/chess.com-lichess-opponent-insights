import { useRef } from "react";
import { prefersStillness } from "@/motion.js";

export function useShowBoard() {
  const boardArea = useRef(null);
  const card = useRef(null);

  const scrollTo = (part, block) =>
    part.current.scrollIntoView({ block, behavior: prefersStillness() ? "auto" : "smooth" });

  function fitsAboveCard() {
    const { height, bottom } = boardArea.current.getBoundingClientRect();
    return height <= window.innerHeight && bottom <= card.current.getBoundingClientRect().top;
  }

  function showBoard() {
    if (fitsAboveCard()) scrollTo(boardArea, "nearest");
  }

  function showBoardOrCard() {
    if (fitsAboveCard()) return showBoard();
    const { top, bottom } = card.current.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) scrollTo(card, "start");
  }

  return { boardArea, card, showBoard, showBoardOrCard };
}
