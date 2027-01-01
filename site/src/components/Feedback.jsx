import { useId, useState } from "react";
import { focusOnArrival } from "@/focus.js";
import { readVerdicts, saveVerdicts } from "@/storage/saved.js";
import { useText } from "@/hooks/useText.js";
import { LONGEST_NOTE, REASONS } from "@/usage/contract.js";
import { sendReport } from "@/usage/reports.js";
import "./Feedback.css";

export function Feedback({ game, ply, kind, sentence }) {
  const { t, code } = useText();
  const id = useId();
  const key = [game.site, game.id, game.side, ply ?? "story"].join("/");
  const [saved, setSaved] = useState(() => readVerdicts()[key] ?? null);
  const [draft, setDraft] = useState(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [hasAnswered, setHasAnswered] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const arrival = hasAnswered ? focusOnArrival : null;

  async function save({ isUseful, reasons, note = "" }) {
    const move = game.moves[ply]?.san ?? null;
    const position = game.positions[move ? ply : game.positions.length - 1];
    const entry = { isUseful, reasons, note, kind, position, move, language: code, sentence };
    const isAddedNote = isUseful && Boolean(saved?.isUseful);
    setIsSending(true);
    const isSent = await sendReport({ type: "feedback", ...entry, ...(isAddedNote && { isAddedNote }) });
    setIsSending(false);
    setHasFailed(!isSent);
    if (!isSent) return;
    saveVerdicts({ ...readVerdicts(), [key]: entry });
    answer(entry);
  }

  function answer(next, nextDraft = null) {
    setSaved(next);
    setDraft(nextDraft);
    setHasFailed(false);
    setHasAnswered(true);
  }

  const unlessSending = (act) => () => !isSending && act();

  const toggle = (reason) =>
    setDraft({
      ...draft,
      reasons: draft.reasons.includes(reason)
        ? draft.reasons.filter((other) => other !== reason)
        : [...draft.reasons, reason],
    });

  if (saved && !draft) {
    return (
      <div key="saved" className="feedback" role="status" ref={arrival}>
        <span>{t(saved.isUseful ? (saved.note ? "feedbackThanksNote" : "feedbackThanks") : "feedbackThanksNo")}</span>
        {saved.isUseful && !saved.note && (
          <button
            type="button"
            className="button button--small"
            onClick={() => answer(saved, { isUseful: true, reasons: [], note: "" })}
          >
            {t("feedbackAdd")}
          </button>
        )}
        <button type="button" className="button button--small" onClick={() => answer(null)}>
          {t("feedbackChange")}
        </button>
      </div>
    );
  }

  if (!draft) {
    return (
      <div key="question" className="feedback" role="group" aria-label={t("feedbackQuestion")} ref={arrival}>
        <span>{t("feedbackQuestion")}</span>
        <button
          type="button"
          className="button button--small"
          aria-disabled={isSending}
          onClick={unlessSending(() => save({ isUseful: true, reasons: [] }))}
        >
          {t("feedbackYes")}
        </button>
        <button
          type="button"
          className="button button--small"
          aria-disabled={isSending}
          onClick={unlessSending(() => answer(saved, { isUseful: false, reasons: [], note: "" }))}
        >
          {t("feedbackNo")}
        </button>
        {hasFailed && <span role="alert">{t("feedbackFailed")}</span>}
      </div>
    );
  }

  return (
    <form
      className="feedback feedback--details"
      aria-label={t("feedbackQuestion")}
      ref={draft.isUseful ? null : arrival}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSending) save({ ...draft, note: draft.note.trim() });
      }}
    >
      {!draft.isUseful && (
        <fieldset>
          <legend>{t("feedbackWhy")}</legend>
          <div className="feedback__reasons">
            {REASONS.map((reason) => (
              <label key={reason} className="feedback__reason">
                <input
                  type="checkbox"
                  checked={draft.reasons.includes(reason)}
                  aria-disabled={isSending}
                  onChange={unlessSending(() => toggle(reason))}
                />
                {t(`feedbackReason_${reason}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="feedback__note" htmlFor={id}>
        {t(draft.isUseful ? "feedbackAddWhy" : "feedbackNote")}
      </label>
      <textarea
        id={id}
        ref={draft.isUseful ? arrival : null}
        rows={2}
        maxLength={LONGEST_NOTE}
        value={draft.note}
        readOnly={isSending}
        onChange={(event) => setDraft({ ...draft, note: event.target.value })}
      />
      {hasFailed && <p role="alert">{t("feedbackFailed")}</p>}
      <div className="feedback__actions">
        <small>{t("feedbackLength", { length: draft.note.length, longest: LONGEST_NOTE })}</small>
        <button
          type="button"
          className="button button--back"
          aria-disabled={isSending}
          onClick={unlessSending(() => answer(saved))}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          className="button button--main"
          aria-disabled={isSending}
          disabled={draft.reasons.length === 0 && !draft.note.trim()}
        >
          {t("feedbackSend")}
        </button>
      </div>
    </form>
  );
}

export function CopyFeedback() {
  const { t, tCount } = useText();
  const [isCopied, setIsCopied] = useState(false);
  const answers = readVerdicts();
  const count = Object.keys(answers).length;
  if (count === 0 || !navigator.clipboard) return null;

  async function copy() {
    await navigator.clipboard.writeText(JSON.stringify(answers, null, 2));
    setIsCopied(true);
  }
  return (
    <button type="button" className="link-button" onClick={copy}>
      {isCopied ? t("copied") : tCount("copyAnswers", count)}
    </button>
  );
}
