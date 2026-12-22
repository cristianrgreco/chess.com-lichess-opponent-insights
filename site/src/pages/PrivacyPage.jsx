import { useState } from "react";
import { ISSUES_URL, POLICY_URL } from "@/config.js";
import { forgetLibrary } from "@/library/library.js";
import { forgetEverything } from "@/storage/saved.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { forgetUsage, readIsUncounted, saveIsUncounted } from "@/usage/usage.js";
import { useText } from "@/hooks/useText.js";
import "./AboutPage.css";

const SECTIONS = ["reads", "keeps", "receives", "host"];

export function PrivacyPage() {
  const { t } = useText();
  usePageTitle(t("privacy"));
  const [isForgotten, setIsForgotten] = useState(false);
  const [isUncounted, setIsUncounted] = useState(readIsUncounted);

  async function forget() {
    forgetLibrary();
    forgetUsage();
    await forgetEverything();
    if (isUncounted) saveIsUncounted(true);
    setIsForgotten(true);
  }

  function changeCounting() {
    saveIsUncounted(!isUncounted);
    setIsUncounted(!isUncounted);
  }

  return (
    <div className="about">
      <h1>{t("privacy")}</h1>
      <p>{t("privacyIntro")}</p>
      {SECTIONS.map((section) => (
        <section key={section}>
          <h2>{t(`privacy_${section}Title`)}</h2>
          <p>{t(`privacy_${section}Text`)}</p>
          {section === "keeps" &&
            (isForgotten ? (
              <p role="status">{t("forgotten")}</p>
            ) : (
              <button type="button" className="button" onClick={forget}>
                {t("forget")}
              </button>
            ))}
          {section === "receives" && (
            <p>
              <button type="button" className="button" onClick={changeCounting}>
                {t(isUncounted ? "countAgain" : "dontCount")}
              </button>{" "}
              <span role="status">{isUncounted && t("notCounted")}</span>
            </p>
          )}
        </section>
      ))}
      <section>
        <h2>{t("privacyExtensionTitle")}</h2>
        <p>
          {t("privacyExtensionText")} <a href={POLICY_URL}>{t("privacyExtensionLink")}</a>.
        </p>
      </section>
      <section>
        <h2>{t("privacyQuestionsTitle")}</h2>
        <p>
          {t("privacyQuestionsText")} <a href={ISSUES_URL}>{t("privacyQuestionsLink")}</a>.
        </p>
      </section>
    </div>
  );
}
