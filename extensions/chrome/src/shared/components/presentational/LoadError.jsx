import { t } from "@/shared/i18n.js";

export default function LoadError({ site, onRetry }) {
  return (
    <div className="ca_load_error" role="alert">
      <p>
        <b>{t("loadFailed")}</b>
        <span>{t("siteBusy", site)}</span>
      </p>
      <button type="button" className="ca_button" onClick={onRetry}>
        {t("tryAgain")}
      </button>
    </div>
  );
}
