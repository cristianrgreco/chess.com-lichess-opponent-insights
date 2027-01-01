import { useText } from "@/hooks/useText.js";
import "./StepButtons.css";

const STEPS = [
  { name: "first", shape: "M5 4h2v16H5zM19 4v16L9 12z", to: () => 0 },
  { name: "previous", shape: "M17 4v16L7 12z", to: (position) => position - 1 },
  { name: "next", shape: "M7 4v16l10-8z", to: (position) => position + 1 },
  { name: "last", shape: "M17 4h2v16h-2zM5 4v16l10-8z", to: (_, last) => last },
];

export function StepButtons({ position, last, onMove, children: middle }) {
  const hasMiddle = middle !== undefined;
  const { t } = useText();
  return (
    <div className={`steps ${hasMiddle ? "steps--around" : ""}`} role="group" aria-label={t("moves")}>
      {hasMiddle && <div className="steps__middle">{middle}</div>}
      {STEPS.map(({ name, shape, to }) => {
        const isAtEnd = position === (["first", "previous"].includes(name) ? 0 : last);
        return (
          <button
            key={name}
            type="button"
            className="steps__button"
            aria-label={t(`step_${name}`)}
            title={t(`step_${name}`)}
            aria-disabled={isAtEnd}
            onClick={() => !isAtEnd && onMove(to(position, last))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={shape} />
            </svg>
          </button>
        );
      })}
    </div>
  );
}
