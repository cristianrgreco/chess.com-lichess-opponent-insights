import { useText } from "@/hooks/useText.js";

export function ReadingStatus({ library, isFindingPatterns }) {
  const { t } = useText();
  const { isChecking, isFirstTime, hasFailed, read, readable } = library;
  if (isFirstTime) return null;
  if (hasFailed) return <Toast title={t("problem_engine")} />;
  if (read === readable) return isChecking ? <Toast title={t("checkingGames")} /> : null;
  const label = t("readingQuietly", { read, total: readable });
  return (
    <Toast
      title={t(isFindingPatterns ? "readingPatterns" : "readingShort")}
      detail={t("readingCount", { read, total: readable })}
    >
      <span
        className="reading-status__bar"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={readable}
        aria-valuenow={read}
      >
        <span style={{ scale: `${read / readable} 1` }} />
      </span>
    </Toast>
  );
}

const Toast = ({ title, detail = null, children = null }) => (
  <div className="reading-status" role="status">
    <span className="reading-status__text">
      <b>{title}</b>
      {detail && <span>{detail}</span>}
    </span>
    {children}
  </div>
);
