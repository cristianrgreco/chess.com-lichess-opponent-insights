import { useEffect, useState } from "react";
import { readPanelOpen, savePanelOpen } from "@/chesscom/panel-preference.js";

export default function usePanelOpen({ hasInsights }) {
  const [savedOpen, setSavedOpen] = useState(null);
  const [choice, setChoice] = useState(null);
  const [openWhileLoading, setOpenWhileLoading] = useState(false);
  const open = choice ?? false;

  useEffect(() => {
    readPanelOpen().then(setSavedOpen);
  }, []);

  if (choice === null && hasInsights && savedOpen !== null) {
    setChoice(savedOpen);
  }
  if (!hasInsights && openWhileLoading !== open) {
    setOpenWhileLoading(open);
  }

  function togglePanel() {
    setChoice(!open);
    savePanelOpen(!open);
  }

  return { open, openWhileLoading, togglePanel };
}
