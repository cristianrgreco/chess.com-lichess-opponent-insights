import { ENGINE_LICENCE, ENGINE_SOURCE, ISSUES_URL, PEOPLE_LICENCE, PEOPLE_SOURCE, SOURCE_URL } from "@/config.js";
import { Link } from "@/components/Link.jsx";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { useText } from "@/hooks/useText.js";
import "./AboutPage.css";

export function AboutPage() {
  const { t } = useText();
  usePageTitle(t("about"));
  return (
    <div className="about">
      <h1>{t("about")}</h1>
      <p>{t("aboutIntro")}</p>
      <section>
        <h2>{t("aboutHowTitle")}</h2>
        <p>
          {t("aboutHow")} <Link href="/privacy">{t("privacy")}</Link>
        </p>
      </section>
      <section>
        <h2>{t("aboutFeedbackTitle")}</h2>
        <p>
          {t("aboutFeedback")} <a href={ISSUES_URL}>{t("aboutIssues")}</a>, <a href={SOURCE_URL}>{t("aboutCode")}</a>
        </p>
      </section>
      <section>
        <h2>{t("aboutCreditsTitle")}</h2>
        <p>
          {t("aboutEngine")} <a href={ENGINE_LICENCE}>{t("aboutEngineLicence")}</a>,{" "}
          <a href={ENGINE_SOURCE}>{t("aboutEngineSource")}</a>.
        </p>
        <p>
          {t("aboutPeople")} <a href={PEOPLE_LICENCE}>{t("aboutEngineLicence")}</a>,{" "}
          <a href={PEOPLE_SOURCE}>{t("aboutEngineSource")}</a>.
        </p>
        <p>{t("aboutPieces")}</p>
      </section>
    </div>
  );
}
