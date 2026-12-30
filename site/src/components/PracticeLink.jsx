import { Link } from "@/components/Link.jsx";
import { leaveFinishedSet } from "@/hooks/usePracticeSession.js";
import { useText } from "@/hooks/useText.js";

export function PracticeLink({ pattern = null, isMain = false, isHidden = false }) {
  const { t } = useText();
  return (
    <Link
      className={`button ${isMain ? "button--main" : ""} ${isHidden ? "button--hidden" : ""}`}
      href={pattern ? `/practice?pattern=${pattern}` : "/practice"}
      onClick={leaveFinishedSet}
    >
      {t(pattern ? "practiceThese" : "practice")}
    </Link>
  );
}
