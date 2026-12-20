import { useEffect, useState } from "react";
import { readPanelOpen, savePanelOpen } from "@/chesscom/panel-preference.js";

export default function usePanelOpen({ hasInsights }) {
  const [savedOpen, setSavedOpen] = useState(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    readPanelOpen().then(setSavedOpen);
  }, []);

  if (open === null && hasInsights && savedOpen !== null) {
    setOpen(savedOpen);
  }

  function togglePanel() {
    setOpen(!open);
    savePanelOpen(!open);
  }

  return { open: open ?? false, togglePanel };
}
