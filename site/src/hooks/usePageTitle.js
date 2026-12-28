import { useEffect, useSyncExternalStore } from "react";
import { createStore } from "@/engine/create-store.js";
import { useText } from "@/hooks/useText.js";

const openPage = createStore("");

export const useOpenPage = () => useSyncExternalStore(openPage.subscribe, openPage.get);

export function usePageTitle(title = null) {
  const { t } = useText();
  const name = t("name");
  const homeTitle = t("homeTitle");
  useEffect(() => {
    document.title = title ? `${title} · ${name}` : homeTitle;
    openPage.set(title ?? name);
    return () => {
      document.title = homeTitle;
      openPage.set("");
    };
  }, [title, name, homeTitle]);
}
