import { useState } from "react";
import { readStored, store } from "@/shared/storage.js";

const PANEL_OPEN = "chesscomPanelOpen";

export const readSavedOpen = () => readStored("local", PANEL_OPEN, true);

export default function useSavedOpen(savedOpen) {
  const [isOpen, setIsOpen] = useState(savedOpen);

  function saveOpen(choice) {
    setIsOpen(choice);
    store("local", PANEL_OPEN, choice);
  }

  return [isOpen, saveOpen];
}
