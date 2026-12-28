import PassingButton from "@/shared/components/PassingButton.jsx";
import { t } from "@/shared/i18n.js";

export default function LoadError({ site, onRetry }) {
  return (
    <div className="ca_load_error" role="alert">
      <p>
        <b>{t("loadFailed")}</b>
        <span>{t("siteBusy", site)}</span>
      </p>
      <PassingButton className="ca_button" onClick={onRetry}>
        {t("tryAgain")}
      </PassingButton>
    </div>
  );
}
