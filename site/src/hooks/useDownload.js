import { useState, useSyncExternalStore } from "react";
import { download } from "@/engine/download.js";

export const useDownload = () => useSyncExternalStore(download.subscribe, download.get);
export const useHasStockfish = () => useSyncExternalStore(download.subscribe, () => download.get().isReady);

export function useWholeWait(ofReading, { games = 1, needsStockfish = true } = {}) {
  const { share, isReady } = useDownload();
  const [wasSeen, setWasSeen] = useState(false);
  if (needsStockfish && share !== null && !wasSeen) setWasSeen(true);
  const downloaded = isReady ? 1 : (share ?? 0);
  const ofWait = wasSeen ? (downloaded + ofReading * games) / (1 + games) : ofReading;
  const [highest, setHighest] = useState(ofWait);
  if (ofWait > highest) setHighest(ofWait);
  return highest;
}
