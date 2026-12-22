import { createContext, useContext, useEffect, useMemo } from "react";
import { readFlag, toFlag, USUAL_COLOURS } from "@/board/colours.js";
import { readBoards, saveBoards } from "@/storage/saved.js";

export const BoardsContext = createContext(USUAL_COLOURS);
export const useBoardColours = (site) => useContext(BoardsContext)[site] ?? USUAL_COLOURS.chesscom;

export function useBoards({ path, hash }) {
  const [, site] = path.split("/");
  const flag = new URLSearchParams(hash.slice(1)).get("board");
  const boards = useMemo(() => {
    const saved = Object.fromEntries(Object.entries(readBoards()).map(([name, value]) => [name, readFlag(value)]));
    const onLink = site in USUAL_COLOURS ? { [site]: readFlag(flag) } : {};
    return Object.fromEntries(
      Object.entries(USUAL_COLOURS).map(([name, usual]) => [name, onLink[name] ?? saved[name] ?? usual]),
    );
  }, [site, flag]);

  useEffect(() => {
    const colours = readFlag(flag);
    if (colours && site in USUAL_COLOURS) saveBoards({ ...readBoards(), [site]: toFlag(colours) });
  }, [site, flag]);

  return boards;
}
