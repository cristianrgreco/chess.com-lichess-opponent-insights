import { GameRow } from "@/components/GameRow.jsx";
import { Link } from "@/components/Link.jsx";
import { applyFilters, readChosen } from "@/library/filters.js";
import { isReadable } from "@/library/lists.js";
import { hasPuzzles } from "@/library/practice.js";
import { findMarks, keyOf } from "@/storage/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { addressOf, gamesAddress } from "@/hooks/useLocation.js";
import { countUse } from "@/usage/usage.js";
import { useText } from "@/hooks/useText.js";
import "./NextGame.css";

function findNext(games, game, chosen, storyOf) {
  const listed = applyFilters(games, chosen, storyOf);
  const index = listed.findIndex((other) => keyOf(other) === keyOf(game));
  if (index >= 0) return listed.slice(index + 1).find(isReadable) ?? null;
  return games.find((other) => other.result === "lost" && isReadable(other) && keyOf(other) !== keyOf(game)) ?? null;
}

export function useNextGame(game) {
  const { games, storyOf } = useLibrary();
  const address = gamesAddress();
  const chosen = readChosen(new URL(address, window.location.origin).searchParams);
  const next = games.length > 0 ? findNext(games, game, chosen, storyOf) : null;
  return next && { game: next, story: storyOf(next), address: addressOf(next) };
}

export function NextGame({ next }) {
  const { t } = useText();
  const { games, storyOf } = useLibrary();
  if (games.length === 0) return null;

  return (
    <section className="next-game">
      {next && (
        <>
          <h2>{t("nextGame")}</h2>
          <GameRow
            game={next.game}
            story={next.story}
            mark={findMarks([next.game]).get(next.game)}
            className="game-row--next"
          >
            <Arrow />
          </GameRow>
        </>
      )}
      <div className="buttons">
        {hasPuzzles(games, storyOf) && (
          <Link className="button" href="/practice">
            {t("practice")}
          </Link>
        )}
        <Link className="button" href={gamesAddress()}>
          {t("allGames")}
        </Link>
      </div>
    </section>
  );
}

export function NextGameLink({ next }) {
  const { t } = useText();
  return (
    <Link className="button button--small next-link" href={next.address} onClick={() => countUse("nextGame")}>
      {t("nextGame")}
      <Arrow />
    </Link>
  );
}

const Arrow = () => (
  <svg className="next-arrow" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9 5 7 7-7 7" />
  </svg>
);
