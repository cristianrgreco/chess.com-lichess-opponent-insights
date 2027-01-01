import { Arrow } from "@/components/Arrow.jsx";
import { GameRow } from "@/components/GameRow.jsx";
import { Link } from "@/components/Link.jsx";
import { PracticeLink } from "@/components/PracticeLink.jsx";
import { applyFilters, gamesReplayed, readChosen, readReplayed } from "@/library/filters.js";
import { isReadable } from "@/library/lists.js";
import { hasPuzzles } from "@/library/practice.js";
import { findMarks, gameKeyOf } from "@/storage/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { addressOf, gamesAddress } from "@/hooks/useLocation.js";
import { countUse } from "@/usage/usage.js";
import { useText } from "@/hooks/useText.js";
import "./NextGame.css";

const gamesQuery = () => new URL(gamesAddress(), window.location.origin).searchParams;

function findNext(games, game, chosen, storyOf) {
  const listed = applyFilters(games, chosen, storyOf);
  const index = listed.findIndex((other) => gameKeyOf(other) === gameKeyOf(game));
  if (index >= 0) return listed.slice(index + 1).find(isReadable) ?? null;
  return (
    games.find((other) => other.result === "lost" && isReadable(other) && gameKeyOf(other) !== gameKeyOf(game)) ?? null
  );
}

export function useNextGame(game) {
  const { games, storyOf } = useLibrary();
  const next = games.length > 0 ? findNext(games, game, readChosen(gamesQuery()), storyOf) : null;
  return next && { game: next, story: storyOf(next), address: addressOf(next) };
}

export function NextGame({ next }) {
  const { t } = useText();
  const { games, storyOf } = useLibrary();
  if (games.length === 0) return null;
  const { site, speed } = readReplayed(gamesQuery());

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
          />
        </>
      )}
      <div className="buttons">
        {hasPuzzles(gamesReplayed(games, { site, speed }), storyOf) && <PracticeLink site={site} speed={speed} />}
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
