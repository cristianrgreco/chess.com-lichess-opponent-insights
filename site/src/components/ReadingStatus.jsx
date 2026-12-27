import { useState, useSyncExternalStore } from "react";
import { shareOf } from "@/library/batch.js";
import { sharesRead } from "@/library/store.js";
import { useText } from "@/hooks/useText.js";
import "./ReadingStatus.css";

export function ReadingStatus({ library: { hasFailed, batch } }) {
  const { t } = useText();
  const { id, read, total, isNew } = batch;
  if (hasFailed) return <Toast title={t("problem_engine")} />;
  if (total === 0) return null;
  const detail =
    total === 1 ? t(isNew ? "readingNewOne" : "readingOne") : t(isNew ? "readingNewCount" : "readingCount", batch);
  return (
    <Toast title={t("readingShort")} detail={detail} isDone={read === total}>
      <Bar key={id} batch={batch} />
    </Toast>
  );
}

const Toast = ({ title, detail = null, isDone = false, children = null }) => (
  <div className={`reading-status ${isDone ? "reading-status--done" : ""}`.trim()} role="status">
    <span className="reading-status__text">
      <b>{title}</b>
      {detail && <span>{detail}</span>}
    </span>
    {children}
  </div>
);

function Bar({ batch }) {
  const { t } = useText();
  const { read, total } = batch;
  const share = shareOf(batch, useSyncExternalStore(sharesRead.subscribe, sharesRead.get));
  const [shown, setShown] = useState(share);
  if (share > shown) setShown(share);
  return (
    <span
      className="reading-status__bar"
      role="progressbar"
      aria-label={t("readingQuietly", { read, total })}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={read}
    >
      <span style={{ scale: `${shown} 1` }} />
    </span>
  );
}
