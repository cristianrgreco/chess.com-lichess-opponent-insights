import { useState } from "react";
import { PageStylesContext } from "@/shared";

export default function PageStylesWrapper({ children }) {
  const [pageStyles] = useState(() => {
    const style = getComputedStyle(document.body);
    return {
      fontColour: style.getPropertyValue("--color"),
      successColour: style.getPropertyValue("--success"),
      errorColour: style.getPropertyValue("--error"),
    };
  });

  return <PageStylesContext.Provider value={pageStyles}>{children}</PageStylesContext.Provider>;
}
