import { useText } from "@/hooks/useText.js";
import { localeOf } from "@/text/index.js";

export function useDates() {
  const { code } = useText();
  return (at, month = "long", year = undefined) =>
    new Date(at).toLocaleDateString(localeOf(code), { day: "numeric", month, year });
}
