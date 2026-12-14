import { locale, t } from "@/shared/i18n.js";

const oneDecimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const atMostOneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

export const percent = (share) => `${Math.round(share * 100)}%`;

export const precisePercent = (share) => `${oneDecimal.format(share * 100)}%`;

export const clockTime = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

export const secondsPerMove = (seconds) =>
  t("seconds", seconds < 9.5 ? atMostOneDecimal.format(seconds) : Math.round(seconds));
