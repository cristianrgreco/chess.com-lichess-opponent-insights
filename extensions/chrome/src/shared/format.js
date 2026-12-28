import { locale, t } from "@/shared/i18n.js";

export const LONGEST_COUNTED_SECONDS = 90;
const atMostOneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

export const percent = (share) => `${Math.round(share * 100)}%`;

export const precisePercent = (share) => `${atMostOneDecimal.format(share * 100)}%`;

export const clockTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

export function secondsPerMove(seconds) {
  if (seconds > LONGEST_COUNTED_SECONDS) return clockTime(seconds);
  return t("seconds", seconds < 9.5 ? atMostOneDecimal.format(seconds) : Math.round(seconds));
}
