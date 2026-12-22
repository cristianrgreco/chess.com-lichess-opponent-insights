import { useEffect } from "react";
import { useText } from "@/hooks/useText.js";

export function usePageTitle(title) {
  const { t } = useText();
  const name = t("name");
  const homeTitle = t("homeTitle");
  useEffect(() => {
    document.title = `${title} · ${name}`;
    return () => {
      document.title = homeTitle;
    };
  }, [title, name, homeTitle]);
}
