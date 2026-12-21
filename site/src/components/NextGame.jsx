import { encodeGame } from "@insights/handoff.js";
import { Link } from "@/components/Link.jsx";
import { applyFilters, readChosen } from "@/game/filters.js";
import { findPuzzles } from "@/game/practice.js";
import { keyOf } from "@/games/saved.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { gamesAddress } from "@/hooks/useLocation.js";
import { useText } from "@/hooks/useText.js";
import { describeHeadline, describeOpponent, describeResult } from "@/text/describe.js";

function findNext(games, game, chosen, storyOf) {
  const listed = applyFilters(games, chosen, storyOf);
  const index = listed.findIndex((other) => keyOf(other) === keyOf(game));
  if (index >= 0) return listed.slice(index + 1).find(({ moves }) => moves.length > 0) ?? null;
  return games.find((other) => other.result === "lost" && keyOf(other) !== keyOf(game)) ?? null;
}

export function NextGame({ game }) {
  const text = useText();
  const { t } = text;
  const { games, storyOf } = useLibrary();
  const address = gamesAddress();
  if (games.length === 0) return null;
  const next = findNext(games, game, readChosen(new URL(address, window.location.origin).searchParams), storyOf);
  const story = next && storyOf(next);

  return (
    <section className="next-game">
      {next && (
        <Link className="button button--main next-game__link" href={`/${next.site}/${next.id}#${encodeGame(next)}`}>
          <small>{t("nextGame")}</small>
          <span>
            {story ? describeHeadline(text, next, story) : describeResult(text, next)}, {describeOpponent(text, next)}
          </span>
        </Link>
      )}
      {findPuzzles(games, storyOf).length > 0 && (
        <Link className="button" href="/practice">
          {t("practice")}
        </Link>
      )}
      <Link className="button" href={address}>
        {t("allGames")}
      </Link>
    </section>
  );
}
