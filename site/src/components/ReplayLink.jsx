import { Link } from "@/components/Link.jsx";
import { leaveFinishedSet } from "@/hooks/useReplaySession.js";
import { useText } from "@/hooks/useText.js";

export function ReplayLink({ pattern = null, isMain = false }) {
  const { t } = useText();
  return (
    <Link
      className={`button ${isMain ? "button--main button--small" : ""}`}
      href={pattern ? `/replay?pattern=${pattern}` : "/replay"}
      onClick={leaveFinishedSet}
    >
      {t(pattern ? "replayThese" : "replay")}
    </Link>
  );
}
