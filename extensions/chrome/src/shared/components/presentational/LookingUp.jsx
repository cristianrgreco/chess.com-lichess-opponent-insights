import { t } from "@/shared/i18n.js";

export default function LookingUp() {
  return (
    <p className="ca_insight" role="status">
      <svg className="ca_spinner" viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="7" cy="7" r="5.5" opacity="0.25" />
          <path d="M7 1.5A5.5 5.5 0 0 1 12.5 7" />
        </g>
      </svg>
      <b>{t("loading")}</b>
      <span aria-hidden="true">{"\u00a0"}</span>
    </p>
  );
}
