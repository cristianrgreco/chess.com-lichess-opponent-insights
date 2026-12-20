import { useState } from "react";
import { readVerdicts, saveVerdicts } from "@/games/saved.js";
import { useText } from "@/hooks/useText.js";

export function Verdict({ game, ply, sentence }) {
  const { t, code } = useText();
  const key = [game.site, game.id, game.side, ply ?? "story"].join("/");
  const [verdict, setVerdict] = useState(() => readVerdicts()[key]?.verdict ?? null);

  function choose(next) {
    setVerdict(next);
    saveVerdicts({ ...readVerdicts(), [key]: { verdict: next, language: code, sentence } });
  }

  return (
    <div className="verdict" role="group" aria-label={t("isThisRight")}>
      <span>{t("isThisRight")}</span>
      {["right", "wrong"].map((option) => (
        <button
          key={option}
          type="button"
          className="verdict__option"
          aria-pressed={verdict === option}
          onClick={() => choose(option)}
        >
          {t(option)}
        </button>
      ))}
    </div>
  );
}

export function CopyVerdicts() {
  const { t, tCount } = useText();
  const [isCopied, setIsCopied] = useState(false);
  const verdicts = readVerdicts();
  const count = Object.keys(verdicts).length;
  if (count === 0 || !navigator.clipboard) return null;

  async function copy() {
    await navigator.clipboard.writeText(JSON.stringify(verdicts, null, 2));
    setIsCopied(true);
  }
  return (
    <button type="button" className="link-button" onClick={copy}>
      {isCopied ? t("copied") : tCount("copyAnswers", count)}
    </button>
  );
}
