import { renderHook } from "@testing-library/react";
import { useComparisons } from "@/hooks/useComparisons.js";
import { compareWithLevel } from "@/library/level.js";

vi.mock("@/library/level.js", () => ({ compareWithLevel: vi.fn() }));

const LONG_ENOUGH = Array.from({ length: 60 }, (_, ply) => ({ ply }));
const listOf = (name, count) => Array.from({ length: count }, (_, id) => ({ id: `${name} ${id}`, moves: LONG_ENOUGH }));
const ALL = { site: "all", speed: "all", fact: null };
const READ = { storyOf: () => ({}) };
const UNREAD = { storyOf: () => undefined };
const WITH_MISTAKES = { isWaiting: false, hasMistakes: true };

const findFacts = (...names) => compareWithLevel.mockReturnValue(names.map((name) => ({ name })));
const open = (props) =>
  renderHook(({ library, games, chosen, row }) => useComparisons(library, games, chosen, row), {
    initialProps: { library: READ, games: listOf("game", 12), chosen: ALL, row: WITH_MISTAKES, ...props },
  });
const shown = ({ result }) => result.current.facts.map(({ name, isLate }) => (isLate ? `${name}, late` : name));
const readLast = () => compareWithLevel.mock.lastCall[1].read;

beforeEach(() => findFacts());

test("counts only the games of the chosen site and speed, and never those of another choice", () => {
  const [games, rapid] = [listOf("blitz", 12), listOf("rapid", 12)];
  const { rerender } = open({ games });
  expect(readLast()).toBe(games);

  rerender({ library: UNREAD, games: rapid, chosen: { ...ALL, speed: "rapid" }, row: WITH_MISTAKES });

  expect(readLast()).toBeNull();
});

test("doesn't wait for a game that's too short to be read", () => {
  const games = [...listOf("game", 12), { id: "short", moves: LONG_ENOUGH.slice(0, 2) }];
  open({ games, library: { storyOf: ({ id }) => (id === "short" ? undefined : {}) } });

  expect(readLast()).toBe(games);
});

test("puts a card first when the list itself comes a moment later", () => {
  const view = open({ games: [] });

  findFacts("clock");
  view.rerender({ library: READ, games: listOf("game", 12), chosen: ALL, row: WITH_MISTAKES });

  expect(shown(view)).toEqual(["clock"]);
});

test("keeps each card where it came, whichever is less likely to be luck later", () => {
  findFacts("clock");
  const view = open();
  const count = (...names) => {
    findFacts(...names);
    view.rerender({ library: READ, games: listOf("game", 13), chosen: ALL, row: WITH_MISTAKES });
    return shown(view);
  };

  expect(count("letGo", "rushed", "clock")).toEqual(["clock", "letGo, late", "rushed, late"]);
  expect(count("opening", "rushed", "letGo", "clock")).toEqual([
    "clock",
    "letGo, late",
    "rushed, late",
    "opening, late",
  ]);
});
