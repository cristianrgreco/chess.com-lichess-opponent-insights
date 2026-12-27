import { useState } from "react";
import { readStored, store } from "@/shared/storage.js";

const PREFERENCES = "preferences";
const NOTHING_SAVED = "{}";

export async function readSavedTab() {
  const { currentTab = null } = JSON.parse(await readStored("sync", PREFERENCES, NOTHING_SAVED));
  return currentTab;
}

export default function useSavedTab(savedTab) {
  const [tab, setTab] = useState(savedTab);

  function saveTab(currentTab) {
    setTab(currentTab);
    store("sync", PREFERENCES, JSON.stringify({ currentTab }));
  }

  return [tab, saveTab];
}
