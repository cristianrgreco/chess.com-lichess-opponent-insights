import { useId, useState } from "react";
import { ISSUES_URL, POLICY_URL } from "@/config.js";
import { focusOnArrival } from "@/focus.js";
import { forgetLibrary } from "@/library/library.js";
import { forgetEverything } from "@/storage/saved.js";
import { usePageTitle } from "@/hooks/usePageTitle.js";
import { forgetUsage, readIsUncounted, saveIsUncounted, whyNeverCounted } from "@/usage/usage.js";
import { useText } from "@/hooks/useText.js";
import "./AboutPage.css";

const SECTIONS = ["reads", "keeps", "receives", "host"];
const RECEIVED = ["visit", "level", "use", "reading", "problems", "device", "answers"];

export function PrivacyPage() {
  const { t } = useText();
  usePageTitle(t("privacy"));
  const [isForgotten, setIsForgotten] = useState(false);
  const [isUncounted, setIsUncounted] = useState(readIsUncounted);
  const [neverCounted] = useState(whyNeverCounted);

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
              <p role="status" ref={focusOnArrival}>
                {t("forgotten")}
              </p>
            ) : (
              <Forget onForget={forget} />
            ))}
          {section === "receives" && (
            <>
              <ul className="privacy__facts">
                {RECEIVED.map((fact) => (
                  <li key={fact}>
                    <b>{t(`privacy_${fact}Title`)}</b> <span>{t(`privacy_${fact}Text`)}</span>
                  </li>
                ))}
              </ul>
              <p>{t("privacy_receivesUntil")}</p>
              {neverCounted ? (
                <p>{t(`neverCounted_${neverCounted}`)}</p>
              ) : (
                <p className="buttons">
                  <button type="button" className="button" onClick={changeCounting}>
                    {t(isUncounted ? "countAgain" : "dontCount")}
                  </button>
                  <span role="status">{isUncounted && t("notCounted")}</span>
                </p>
              )}
            </>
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

function Forget({ onForget }) {
  const { t } = useText();
  const warning = useId();
  const [step, setStep] = useState("ready");

  if (step !== "asking") {
    return (
      <button
        key="ask"
        type="button"
        className="button"
        ref={step === "cancelled" ? focusOnArrival : null}
        onClick={() => setStep("asking")}
      >
        {t("forget")}
      </button>
    );
  }
  return (
    <div className="privacy__warning" role="group" aria-labelledby={warning}>
      <p id={warning}>{t("forgetWarning")}</p>
      <div className="buttons">
        <button type="button" className="button" onClick={onForget}>
          {t("forgetAll")}
        </button>
        <button type="button" className="button button--back" ref={focusOnArrival} onClick={() => setStep("cancelled")}>
          {t("cancel")}
        </button>
      </div>
    </div>
  );
}
