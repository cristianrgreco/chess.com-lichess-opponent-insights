import { renderHook } from "@testing-library/react";
import { useNextGame } from "@/components/NextGame.jsx";
import { useLibrary } from "@/hooks/useLibrary.js";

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
