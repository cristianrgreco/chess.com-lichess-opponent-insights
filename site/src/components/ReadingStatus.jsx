import { pauseReading, resumeReading } from "@/games/library.js";
import { useText } from "@/hooks/useText.js";

export function ReadingStatus({ library: { isChecking, isFirstTime, isPaused, hasFailed, read, readable } }) {
  const { t } = useText();
  if (isFirstTime) return null;
  if (hasFailed) return <span className="reading-status">{t("problem_engine")}</span>;
  if (read === readable) return isChecking ? <span className="reading-status">{t("checkingGames")}</span> : null;
  return (
    <span className="reading-status">
      {t(isPaused ? "readingPaused" : "readingQuietly", { read, total: readable })}
      <button type="button" className="link-button" onClick={isPaused ? resumeReading : pauseReading}>
        {t(isPaused ? "resumeReading" : "pauseReading")}
      </button>
    </span>
  );
}
