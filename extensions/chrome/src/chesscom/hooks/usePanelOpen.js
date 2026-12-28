import { useState } from "react";

export default function usePanelOpen({ hasInsights, savedOpen, saveOpen }) {
  const [choice, setChoice] = useState(null);
  const [openWhileLoading, setOpenWhileLoading] = useState(false);
  const open = choice ?? false;

  if (choice === null && hasInsights) {
    setChoice(savedOpen);
  }
  if (!hasInsights && openWhileLoading !== open) {
    setOpenWhileLoading(open);
  }

  function togglePanel() {
    setChoice(!open);
    saveOpen(!open);
  }

  return { open, openWhileLoading, staysClosed: (choice ?? savedOpen) === false, togglePanel };
}
