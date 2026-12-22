import { useEffect, useState } from "react";
import { readStored, store } from "@/shared/storage.js";

const PREFERENCES = "preferences";
const NOTHING_SAVED = "{}";

export default function useSavedTab() {
  const [tab, setTab] = useState(null);

  useEffect(() => {
    readStored("sync", PREFERENCES, NOTHING_SAVED).then((preferences) =>
      setTab((chosen) => chosen ?? JSON.parse(preferences).currentTab ?? null),
    );
  }, []);

  function saveTab(currentTab) {
    setTab(currentTab);
    store("sync", PREFERENCES, JSON.stringify({ currentTab }));
  }

  return [tab, saveTab];
}
