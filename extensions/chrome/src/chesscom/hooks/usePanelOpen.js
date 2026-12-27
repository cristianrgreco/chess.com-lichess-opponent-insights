import { useEffect, useState } from "react";
import { readStored, store } from "@/shared/storage.js";

const PANEL_OPEN = "chesscomPanelOpen";

export default function usePanelOpen({ hasInsights }) {
  const [savedOpen, setSavedOpen] = useState(null);
  const [choice, setChoice] = useState(null);
  const [openWhileLoading, setOpenWhileLoading] = useState(false);
  const open = choice ?? false;

  useEffect(() => {
    readStored("local", PANEL_OPEN, true).then(setSavedOpen);
  }, []);

  if (choice === null && hasInsights && savedOpen !== null) {
    setChoice(savedOpen);
  }
  if (!hasInsights && openWhileLoading !== open) {
    setOpenWhileLoading(open);
  }

  function togglePanel() {
    setChoice(!open);
    store("local", PANEL_OPEN, !open);
  }

  return { open, openWhileLoading, staysClosed: (choice ?? savedOpen) === false, togglePanel };
}
