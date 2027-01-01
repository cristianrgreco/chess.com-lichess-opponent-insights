import { Link } from "@/components/Link.jsx";
import { leaveFinishedSet } from "@/hooks/usePracticeSession.js";
import { useText } from "@/hooks/useText.js";

const nameOf = (pattern) => (pattern ? "practiceThese" : "practice");

function addressOf(replayed) {
  const chosen = Object.entries(replayed).filter(([, value]) => value);
  return chosen.length > 0 ? `/practice?${new URLSearchParams(chosen)}` : "/practice";
}

export function PracticeLink({ pattern = null, site = null, speed = null, isMain = false, name = nameOf(pattern) }) {
  const { t } = useText();
  return (
    <Link
      className={`button ${isMain ? "button--main" : ""}`}
      href={addressOf({ pattern, site, speed })}
      onClick={leaveFinishedSet}
    >
      {t(name)}
    </Link>
  );
}

export function BlankPracticeLink({ pattern = null, isHidden = false }) {
  const { t } = useText();
  return (
    <span className={`button button--blank ${isHidden ? "button--hidden" : ""}`} aria-hidden="true">
      {t(nameOf(pattern))}
    </span>
  );
}
