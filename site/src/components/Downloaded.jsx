import { WASM_BYTES } from "@/engine/stockfish-address.js";
import { useText } from "@/hooks/useText.js";

const MEGABYTE = 1_000_000;

export function Downloaded({ share }) {
  const { t, language } = useText();
  const inMegabytes = new Intl.NumberFormat(language.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <span aria-hidden="true">{t("downloaded", { received: inMegabytes.format((share * WASM_BYTES) / MEGABYTE) })}</span>
  );
}
