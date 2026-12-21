import { ENGINE_LICENCE, ENGINE_SOURCE } from "@/config.js";
import { useText } from "@/hooks/useText.js";

export function AboutPage() {
  const { t } = useText();
  return (
    <div className="about">
      <h1>{t("about")}</h1>
      <p>{t("aboutIntro")}</p>
      <p>{t("aboutPrivacy")}</p>
      <p>{t("aboutPrivacyFeedback")}</p>
      <p>
        {t("aboutEngine")} <a href={ENGINE_LICENCE}>{t("aboutEngineLicence")}</a>,{" "}
        <a href={ENGINE_SOURCE}>{t("aboutEngineSource")}</a>.
      </p>
      <p>{t("aboutPieces")}</p>
      <p>{t("notAffiliated")}</p>
    </div>
  );
}
