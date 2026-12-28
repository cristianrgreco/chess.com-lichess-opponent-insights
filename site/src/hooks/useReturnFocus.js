import { useLayoutEffect, useRef } from "react";
import { focusOn } from "../focus.js";

export function useReturnFocus(place) {
  const part = useRef(null);
  useLayoutEffect(() => {
    const element = part.current;
    const returnTo = element.closest(place);
    return () => {
      if (element.contains(document.activeElement)) focusOn(returnTo);
    };
  }, [place]);
  return part;
}
