import { useSyncExternalStore } from "react";
import { Downloaded } from "@/components/Downloaded.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { readAgain } from "@/library/background-reading.js";
import { shareOf } from "@/library/batch.js";
import { sharesRead } from "@/library/store.js";
import { useDownload, useWholeWait } from "@/hooks/useDownload.js";
import { useText } from "@/hooks/useText.js";
import "./ReadingStatus.css";

export function ReadingStatus({ library: { engineProblem, batch } }) {
  const { t } = useText();
  const { share } = useDownload();
  const { id, read, total } = batch;
  if (engineProblem) {
    return (
      <Toast title={t(`problem_${engineProblem}`)} detail={<span>{t(`problem_${engineProblem}Why`)}</span>}>
        {engineProblem === "download" && (
          <PassingButton className="button button--small" onClick={readAgain}>
            {t("tryRequestAgain")}
          </PassingButton>
        )}
      </Toast>
    );
  }
  if (total === 0) return null;
  return (
    <Toast
      title={t("readingShort")}
      detail={share === null ? <Count key="count" batch={batch} /> : <Downloading key="downloading" share={share} />}
      isDone={read === total}
    >
      <Bar key={id} batch={batch} />
    </Toast>
  );
}

const Toast = ({ title, detail = null, isDone = false, children = null }) => (
  <div className={`reading-status ${isDone ? "reading-status--done" : ""}`.trim()} role="status">
    <span className="reading-status__text">
      <b>{title}</b>
      {detail}
    </span>
    {children}
  </div>
);

function Count({ batch }) {
  const { t } = useText();
  const { total, isNew } = batch;
  if (total === 1) return <span>{t(isNew ? "readingNewOne" : "readingOne")}</span>;
  return <span>{t(isNew ? "readingNewCount" : "readingCount", batch)}</span>;
}

function Downloading({ share }) {
  const { t } = useText();
  return (
    <span>
      {t("downloading")}: <Downloaded share={share} />
    </span>
  );
}

function Bar({ batch }) {
  const { t } = useText();
  const { read, total } = batch;
  const ofGames = shareOf(batch, useSyncExternalStore(sharesRead.subscribe, sharesRead.get));
  const share = useWholeWait(ofGames, { games: total });
  return (
    <span
      className="reading-status__bar"
      role="progressbar"
      aria-label={t("readingQuietly", { read, total })}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={read}
    >
      <span style={{ scale: `${share} 1` }} />
    </span>
  );
}
