import { renderHook, screen } from "@testing-library/react";
import { NextGame, useNextGame } from "@/components/NextGame.jsx";
import { dayOf, findPuzzles } from "@/library/practice.js";
import { GameView } from "@/pages/game/GameView.jsx";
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
  ["?speed=rapid", "/practice"],
])("replays the mistakes of the games that the list showed with %j", async (query, replayed) => {
  const { game: blitz, analysis } = await analyseRecorded("chesscom-031", { onlyTheStory: true });
  useLibrary.mockReturnValue({ games: [blitz], storyOf: () => analysis });
  window.history.replaceState(null, "", `/games${query}`);
  rememberGamesQuery();
  renderInEnglish(<NextGame game={blitz} next={null} />);
  window.history.replaceState(null, "", "/");
  rememberGamesQuery();

  const link = screen.queryByRole("link", { name: "Replay your mistakes" });
  expect(link?.getAttribute("href") ?? null).toBe(replayed);
});

describe("under a game of the set that the player is replaying", () => {
  const openWithSet = async (changes, { query = "", practised = {} } = {}) => {
    const { game: blitz, analysis } = await analyseRecorded("chesscom-031", { onlyTheStory: true });
    const storyOf = () => analysis;
    const [{ key }] = findPuzzles([blitz], storyOf);
    localStorage.setItem("practised", JSON.stringify(practised));
    const set = { pattern: null, site: null, speed: "blitz", day: dayOf(), done: [{ key, result: "first" }] };
    sessionStorage.setItem("practice-session", JSON.stringify({ ...set, current: null, ...changes }));
    window.history.replaceState(null, "", `/games${query}`);
    rememberGamesQuery();
    useLibrary.mockReturnValue({ games: [blitz], storyOf });
    renderInEnglish(<GameView game={blitz} analysis={analysis} line={null} />);
    return screen.getByRole("link", { name: "Replay your mistakes" });
  };
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  test.each([
    ["in a new tab, which has no list", {}, {}, "/practice?speed=blitz"],
    ["for a site", { site: "chesscom" }, { query: "?site=lichess" }, "/practice?site=chesscom&speed=blitz"],
    [
      "with a kind of mistake",
      { pattern: "threat" },
      { query: "?speed=blitz" },
      "/practice?pattern=threat&speed=blitz",
    ],
    ["of every game, whatever the list shows", { speed: null }, { query: "?speed=blitz" }, "/practice"],
    ["saved before there were sets for a speed", { site: undefined, speed: undefined }, {}, "/practice"],
  ])("goes on with a set %s", async (_, changes, list, address) => {
    expect(await openWithSet(changes, list)).toHaveAttribute("href", address);
  });

  test.each([
    ["yesterday's", { day: dayOf() - 1 }],
    ["one without this game", { done: [{ key: "chesscom/another/white/12", result: "first" }] }],
    ["one whose result the player has seen", { summedUp: 1 }],
  ])("follows the list rather than %s", async (_, changes) => {
    expect(await openWithSet(changes, { query: "?site=chesscom" })).toHaveAttribute("href", "/practice?site=chesscom");
  });

  test("waits for the list's games rather than replaying others", async () => {
    const { game: blitz, analysis } = await analyseRecorded("chesscom-031", { onlyTheStory: true });
    const rapid = { ...blitz, id: "rapid", timeControl: { initial: 600, increment: 0 } };
    window.history.replaceState(null, "", "/games?speed=blitz");
    rememberGamesQuery();
    const storyOf = ({ id }) => (id === "rapid" ? analysis : undefined);
    useLibrary.mockReturnValue({ games: [blitz, rapid], storyOf });

    renderInEnglish(<NextGame game={blitz} next={null} />);

    const link = screen.getByRole("link", { name: "Replay your mistakes" });
    expect(link).toHaveAttribute("href", "/practice?speed=blitz");
  });

  test("replays every mistake when the list's have all been replayed today", async () => {
    const { game, analysis } = await analyseRecorded("chesscom-031", { onlyTheStory: true });
    const [{ key }] = findPuzzles([game], () => analysis);
    const practised = { [key]: { result: "first", day: dayOf() } };

    const link = await openWithSet({ summedUp: 1 }, { query: "?speed=blitz", practised });

    expect(link).toHaveAttribute("href", "/practice");
  });
});
