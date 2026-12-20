import { useState } from "react";
import { Board } from "@/components/Board.jsx";
import { readPlayers, savePlayers } from "@/games/saved.js";
import { navigate } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";

const SHOWCASE = [
  { fen: "1k1r1b1r/pp2q1pp/3p1n2/1Np5/Q7/4B3/PPb1BPPP/R3R1K1 b - - 0 14", move: "14.Nb5", before: 92, after: 4 },
  {
    fen: "r2qk1nr/ppp2pp1/2npb2p/3P4/P1B1P3/2P2N1P/5PP1/R1BQK2R b KQkq - 0 11",
    move: "11.d5",
    before: 67,
    after: 90,
  },
  { fen: "2kr1b1r/pp6/2p4p/q2pN1p1/3Pn3/1B1QPRPP/P5P1/1R4K1 b - - 0 21", move: "21.Rf3", before: 95, after: 51 },
  { fen: "2k1Q3/1pp5/4p3/8/p1q5/6P1/6KP/8 b - - 0 31", move: "31.Qe8#", before: 13, after: 100 },
];

export function HomePage() {
  const { t } = useText();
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
      <div className="home__boards">
        {SHOWCASE.map(({ fen, move, before, after }) => (
          <figure key={move}>
            <Board fen={fen} label={move} />
            <figcaption>
              <b>{move}</b> {t("swing", { before, after })}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
