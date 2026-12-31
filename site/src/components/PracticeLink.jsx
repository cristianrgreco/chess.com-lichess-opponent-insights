import { Link } from "@/components/Link.jsx";
import { leaveFinishedSet } from "@/hooks/usePracticeSession.js";
import { useText } from "@/hooks/useText.js";

const nameOf = (pattern) => (pattern ? "practiceThese" : "practice");

export function PracticeLink({ pattern = null, isMain = false }) {
  const { t } = useText();
  return (
    <Link
      className={`button ${isMain ? "button--main" : ""}`}
      href={pattern ? `/practice?pattern=${pattern}` : "/practice"}
      onClick={leaveFinishedSet}
    >
      {t(nameOf(pattern))}
    </Link>
  );
}

export function BlankPracticeLink({ pattern = null, isHidden = false }) {
  const { t } = useText();
  return (
    <span className={`button button--blank sweep ${isHidden ? "button--hidden" : ""}`} aria-hidden="true">
      <span className="blank-text">{t(nameOf(pattern))}</span>
    </span>
  );
}
