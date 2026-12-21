import { useState } from "react";
import { Board } from "@/components/Board.jsx";
import { Link } from "@/components/Link.jsx";
import { readPlayers, savePlayers } from "@/games/saved.js";
import { navigate } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import EXAMPLES from "@/pages/examples.json";

export function HomePage() {
  const { t, code } = useText();
  const [players, setPlayers] = useState(() => ({ chesscom: "", lichess: "", ...readPlayers() }));
  const hasPlayer = Object.values(players).some((name) => name.trim());

  function submit(event) {
    event.preventDefault();
    savePlayers(Object.fromEntries(Object.entries(players).map(([site, name]) => [site, name.trim()])));
    navigate("/games");
  }

  const field = (site, label) => (
    <label className="field">
      <b>{t(label)}</b>
      <input
        type="text"
        value={players[site]}
        placeholder={t("optional")}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={30}
        onChange={(event) => setPlayers({ ...players, [site]: event.target.value })}
      />
    </label>
  );

  return (
    <div className="home">
      <div className="home__intro">
        <h1>{t("tagline")}</h1>
        <p className="home__lead">{t("homeIntro")}</p>
        <form onSubmit={submit}>
          {field("chesscom", "chesscomUsername")}
          {field("lichess", "lichessUsername")}
          <button type="submit" className="button button--main" disabled={!hasPlayer}>
            {t("showGames")}
          </button>
        </form>
        <p className="small">{t("homeNote")}</p>
      </div>
      <section className="home__examples">
        <h2>{t("examples")}</h2>
        <div className="home__boards">
          {EXAMPLES.map(({ address, fen, move, before, after, isFlipped, headline, outcome }) => (
            <Link key={move} className="example" href={address}>
              <Board fen={fen} isFlipped={isFlipped} label={move} site={address.split("/")[1]} />
              <b>{headline[code]}</b>
              <span>
                {t(outcome)}, {t("swing", { before, after })}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
