import { useState } from "react";
import { openLibrary } from "@/library/library.js";
import { readPlayers, savePlayers } from "@/storage/saved.js";
import { toUsername } from "@/library/username.js";
import { navigate } from "@/hooks/useLocation.js";
import { countUse } from "@/usage/usage.js";
import { useText } from "@/hooks/useText.js";
import "./PlayerForm.css";

const FIELDS = [
  ["chesscom", "chesscomUsername"],
  ["lichess", "lichessUsername"],
];

export function PlayerForm() {
  const { t } = useText();
  const [players, setPlayers] = useState(() => ({ chesscom: "", lichess: "", ...readPlayers() }));
  const hasPlayer = Object.values(players).some((name) => name.trim());

  function submit(event) {
    event.preventDefault();
    countUse("giveName");
    savePlayers(Object.fromEntries(Object.entries(players).map(([site, name]) => [site, toUsername(name)])));
    navigate("/games");
    openLibrary(readPlayers());
  }

  return (
    <form onSubmit={submit}>
      {FIELDS.map(([site, label]) => (
        <label key={site} className="field">
          <b>{t(label)}</b>
          <input
            type="text"
            value={players[site]}
            placeholder={t("yourUsername")}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={120}
            onChange={(event) => setPlayers({ ...players, [site]: event.target.value })}
          />
        </label>
      ))}
      <p className="small">{t("oneIsEnough")}</p>
      <button type="submit" className="button button--main" disabled={!hasPlayer}>
        {t("showGames")}
      </button>
    </form>
  );
}
