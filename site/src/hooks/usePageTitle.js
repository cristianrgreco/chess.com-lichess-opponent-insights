import { useEffect } from "react";
import { NAME } from "@/config.js";

export function usePageTitle(title) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} · ${NAME}`;
    return () => {
      document.title = before;
    };
  }, [title]);
}
