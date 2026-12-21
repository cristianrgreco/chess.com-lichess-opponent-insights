import { useEffect } from "react";
import { useText } from "@/hooks/useText.js";

export function usePageTitle(title) {
  const { t } = useText();
  const name = t("name");
  useEffect(() => {
    const before = document.title;
    document.title = `${title} · ${name}`;
    return () => {
      document.title = before;
    };
  }, [title, name]);
}
