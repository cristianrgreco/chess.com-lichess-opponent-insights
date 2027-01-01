import { renderHook, screen } from "@testing-library/react";
import { NextGame, useNextGame } from "@/components/NextGame.jsx";
import { rememberGamesQuery } from "@/hooks/useLocation.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));

const game = (id, plies) => ({
  site: "lichess",
  id,
  side: "white",
  result: "lost",
  ending: "resignation",
  timeControl: null,
  players: { you: { name: "You" }, opponent: { name: "Opponent" } },
  moves: Array(plies).fill({ uci: "e2e4", san: "e4" }),
});

test.each([[["now", "short", "long"]], [["short", "long"]]])("skips games too short to explain in %j", (ids) => {
  const [now, short, long] = [game("now", 40), game("short", 6), game("long", 40)];
  const games = [now, short, long].filter(({ id }) => ids.includes(id));
  useLibrary.mockReturnValue({ games, storyOf: () => undefined });

  const { result } = renderHook(() => useNextGame(now));

  expect(result.current.game).toBe(long);
});

test("knows the game in the list when a link from an older card names its ending differently", () => {
  const [newer, now, older] = [game("newer", 40), game("now", 40), game("older", 40)];
  useLibrary.mockReturnValue({ games: [newer, { ...now, ending: "agreement" }, older], storyOf: () => undefined });

  const { result } = renderHook(() => useNextGame({ ...now, ending: "other" }));

  expect(result.current.game).toBe(older);
});

test.each([
  ["", "/practice"],
  ["?speed=blitz&result=lost&pattern=threat", "/practice?speed=blitz"],
  ["?site=chesscom&speed=blitz", "/practice?site=chesscom&speed=blitz"],
  ["?speed=rapid", null],
])("replays the mistakes of the games that the list showed with %j", async (query, replayed) => {
  const { game: blitz, analysis } = await analyseRecorded("chesscom-031", { onlyTheStory: true });
  useLibrary.mockReturnValue({ games: [blitz], storyOf: () => analysis });
  window.history.replaceState(null, "", `/games${query}`);
  rememberGamesQuery();
  renderInEnglish(<NextGame next={null} />);
  window.history.replaceState(null, "", "/");
  rememberGamesQuery();

  const link = screen.queryByRole("link", { name: "Replay your mistakes" });
  expect(link?.getAttribute("href") ?? null).toBe(replayed);
});
