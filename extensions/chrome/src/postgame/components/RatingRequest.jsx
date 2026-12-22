import { useEffect, useEffectEvent, useRef } from "react";
import { REVIEWS_URL, SUPPORT_URL } from "@site/config.js";
import { t } from "@/shared/i18n.js";

const LONG_ENOUGH_TO_NOTICE_MS = 5000;

export default function RatingRequest({ isShort, onAsked, onClose }) {
  const line = useRef(null);
  const onNoticed = useEffectEvent(onAsked);

  useEffect(() => {
    let timer = null;
    const observer = new IntersectionObserver((entries) => {
      clearTimeout(timer);
      if (entries.at(-1).isIntersecting) timer = setTimeout(() => onNoticed(), LONG_ENOUGH_TO_NOTICE_MS);
    });
    observer.observe(line.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return (
    <div ref={line} className="ca_rating">
      <a href={REVIEWS_URL} target="_blank" rel="noopener" onClick={onAsked}>
        {!isShort && <Star />}
        <span>{t("rateUs")}</span>
      </a>
      <a href={SUPPORT_URL} target="_blank" rel="noopener" onClick={onAsked}>
        <span>{t(isShort ? "reportProblemShort" : "reportProblem")}</span>
      </a>
      <button type="button" aria-label={t("dontAskAgain")} title={t("dontAskAgain")} onClick={onClose}>
        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="m1 1 8 8M9 1 1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

const Star = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
    <path
      d="m12 3 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4-5.7-3.1-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);
