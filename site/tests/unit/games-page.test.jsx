import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { loadOlder, retry } from "@/library/library.js";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/library/library.js", async (original) => ({ ...(await original()), loadOlder: vi.fn(), retry: vi.fn() }));
vi.mock("@/hooks/useSeen.js", () => ({ useSeen: () => undefined }));

const LIBRARY = {
  games: [],
  players: [],
  problems: [],
  storyOf: () => undefined,
  beingRead: new Set(),
  isChecking: false,
  asking: new Set(),
  batch: { id: 0, toRead: [], read: 0, total: 0, isNew: false },
};
const LISTED = ["chesscom-031", "chesscom-014", "chesscom-047", "chesscom-061", "chesscom-000", "chesscom-037"];

const show = (library) => {
  useLibrary.mockReturnValue({ ...LIBRARY, ...library });
  return renderInEnglish(<GamesPage />);
};
const rows = () => [...document.querySelectorAll(".game-row")];

beforeEach(() => {
  window.history.replaceState(null, "", "/games");
});

test("says that a player has no finished games, only once it has looked", () => {
  show({});
  expect(screen.queryByText("No finished games found.")).toBeNull();

  show({ players: [["chesscom", "somebody"]] });
  expect(screen.getByText("No finished games found.")).toBeVisible();
});

test("turns the board of each site that it's asking, and covers no games", async () => {
  const { game } = await analyseRecorded(LISTED[0], { onlyTheStory: true });
  show({
    games: [{ ...game, playedAt: 1_797_000_000_000 }],
    players: [
      ["chesscom", "somebody"],
      ["lichess", "somebody"],
    ],
    isChecking: true,
    asking: new Set(["lichess"]),
  });

  const boards = [...document.querySelectorAll(".username__squares")];
  expect(boards.map(({ classList }) => classList.contains("username__squares--turning"))).toEqual([false, true]);
  expect(screen.getByRole("status")).toHaveTextContent("Checking for new games…");
  expect(screen.getByRole("status")).toHaveClass("visually-hidden");
});

test("shows from the start what comes above the list, so that no game moves while they're read", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const stories = new Map(analysed.map(({ game, analysis }) => [game.id, analysis]));
  const games = analysed.map(({ game }, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const players = [["chesscom", "somebody"]];
  const above = () => [
    ...[...document.querySelectorAll(".games__filters select")].map((menu) => menu.options[0].textContent),
    ...[...document.querySelectorAll(".games__filters a")].map((link) => link.textContent),
  ];
  const { rerender } = show({ games, players });
  const atFirst = above();
  expect(atFirst).toEqual(expect.arrayContaining(["Any mistake", "Newest first", "Replay your mistakes"]));
  expect(document.querySelector(".games__replay")).toHaveClass("games__replay--waiting");

  useLibrary.mockReturnValue({ ...LIBRARY, games, players, storyOf: ({ id }) => stories.get(id) });
  rerender(<GamesPage />);

  expect(above()).toEqual(atFirst);
  expect(document.querySelector(".games__replay")).not.toHaveClass("games__replay--waiting");
});

test("keeps no place for mistakes that nothing will find", async () => {
  const { game } = await analyseRecorded(LISTED[0], { onlyTheStory: true });
  const games = [1, 2, 3].map((id) => ({ ...game, id: String(id), playedAt: 1_797_000_000_000 - id }));

  show({ games, players: [["chesscom", "somebody"]], engineProblem: "engine" });

  expect(screen.queryByRole("heading", { name: /most common mistakes/ })).toBeNull();
});

test("keeps the focus on a button that's busy, and moves it to the page once the button is gone", async () => {
  const { game } = await analyseRecorded(LISTED[0], { onlyTheStory: true });
  const library = { games: [{ ...game, playedAt: 1_797_000_000_000 }], players: [["chesscom", "somebody"]] };
  const problems = [{ site: "lichess", problem: "busy" }];
  const page = () => (
    <main>
      <GamesPage />
    </main>
  );
  const update = (changes) => {
    useLibrary.mockReturnValue({ ...LIBRARY, ...library, ...changes });
    rerender(page());
  };
  useLibrary.mockReturnValue({ ...LIBRARY, ...library, hasOlder: true, problems });
  const { rerender } = renderInEnglish(page());

  for (const [name, busy, action] of [
    ["Show older games", { hasOlder: true, isLoadingOlder: true, problems }, loadOlder],
    ["Try again", { hasOlder: false, isChecking: true, problems }, retry],
  ]) {
    const button = screen.getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
    update(busy);
    if (busy.isLoadingOlder) {
      expect(button).toHaveFocus();
      fireEvent.click(button);
    }
    expect(action).toHaveBeenCalledOnce();
    update({ problems: busy.isLoadingOlder ? problems : [] });
    expect(screen.getByRole("main")).toHaveFocus();
  }
});

const mistakes = () => screen.getByRole("combobox", { name: "Mistake" });
const totalOf = (menu) =>
  [...menu.options].slice(1).reduce((sum, option) => sum + Number(option.textContent.match(/\d+/g).at(-1)), 0);

test("counts only the games it lists when a mistake is chosen", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const stories = new Map(analysed.map(({ game, analysis }) => [game, analysis]));
  const games = [...stories.keys()].map((game, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const storyOf = ({ id }) => [...stories].find(([game]) => game.id === id)[1];
  const lost = games.filter(({ result }) => result === "lost").length;
  show({ games, storyOf, players: [["chesscom", "somebody"]] });
  const lostButton = () => within(screen.getByRole("group", { name: "Result" })).getByRole("button", { name: /^Lost/ });
  expect(lostButton()).toHaveTextContent(`Lost${lost}`);

  fireEvent.change(mistakes(), { target: { value: mistakes().options[1].value } });

  expect(rows().length).toBeLessThan(lost);
  expect(lostButton()).toHaveTextContent(`Lost${rows().length}`);

  fireEvent.change(mistakes(), { target: { value: "" } });
  expect(rows()).toHaveLength(LISTED.length);
});

test("counts mistakes only in the games that the site and speed leave", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const [first, ...others] = analysed.map(({ game }, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const games = [{ ...first, site: "lichess", id: "abcd1234", speed: "rapid" }, ...others];
  const stories = new Map(games.map(({ id }, i) => [id, analysed[i].analysis]));
  const storyOf = ({ id }) => stories.get(id);
  const totalAt = (address) => {
    cleanup();
    window.history.replaceState(null, "", address);
    show({ games, storyOf, players: [["chesscom", "somebody"]] });
    return totalOf(mistakes());
  };

  expect(games[0].result).toEqual("lost");
  expect(totalAt("/games?site=chesscom")).toEqual(totalAt("/games") - 1);
});

describe("with a mistake chosen in the address", () => {
  const openAt = async (address, { isAnalysed = true, ids = LISTED } = {}) => {
    const analysed = await Promise.all(ids.map((id) => analyseRecorded(id, { onlyTheStory: true })));
    const games = analysed.map(({ game }, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
    const storyOf = ({ id }) => (isAnalysed ? analysed.find(({ game }) => game.id === id).analysis : undefined);
    window.history.replaceState(null, "", address);
    show({ games, storyOf, players: [["chesscom", "somebody"]] });
    return mistakes().selectedOptions[0].textContent;
  };

  test("shows it in the menu, even with too few losses to tell the others", async () => {
    expect(await openAt("/games?pattern=king&result=lost", { ids: LISTED.slice(0, 1) })).toContain(
      "Let them at your king",
    );
  });

  test("ignores one that it doesn't know", async () => {
    expect(await openAt("/games?pattern=nonsense")).toEqual("Any mistake");
    expect(rows()).toHaveLength(LISTED.length);
    expect(screen.getByRole("link", { name: /Replay your mistakes/ })).toHaveAttribute("href", "/replay");
  });
});

describe("a player's missing games", () => {
  const NOON = new Date(2026, 11, 30, 12).getTime();
  const HOUR = 60 * 60_000;
  const [today, yesterday] = [LISTED[0], LISTED[5]].map((id, i) => ({
    ...recordedGame(id),
    playedAt: NOON - [1, 20][i] * HOUR,
  }));
  const library = { players: [["chesscom", "somebody"]], mayBeMissingGames: true };
  const hints = () => screen.queryAllByRole("button", { name: "Missing a game?" });

  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: NOON }));
  afterEach(() => vi.useRealTimers());

  test.each([
    ["Today", [today, yesterday]],
    ["Yesterday", [yesterday]],
  ])("are explained once, beside the newest day (%s)", (name, games) => {
    show({ ...library, games });

    const heading = screen.getByRole("heading", { level: 2, name });
    expect(hints()).toEqual([within(heading.parentElement).getByRole("button")]);
    fireEvent.click(hints()[0]);
    expect(screen.getByText(/^New Chess\.com games can take half an hour or more/)).toBeVisible();
  });

  test("are explained when there are no games at all", () => {
    show(library);

    expect(within(screen.getByText("No finished games found.").parentElement).getByRole("button")).toBe(hints()[0]);

    cleanup();
    show({ players: [["lichess", "somebody"]] });
    expect(screen.getByText("No finished games found.")).toBeVisible();
    expect(hints()).toEqual([]);
  });

  test("aren't mentioned among Lichess games only, or when none can be missing", () => {
    const games = [today, { ...yesterday, site: "lichess" }];
    window.history.replaceState(null, "", "/games?site=lichess");
    show({ ...library, games });
    expect([rows().length, hints()]).toEqual([1, []]);

    cleanup();
    window.history.replaceState(null, "", "/games");
    show({ ...library, games, mayBeMissingGames: false });
    expect([rows().length, hints()]).toEqual([2, []]);
  });
});

test("names only the site for a daily game, which has no clock", async () => {
  const { game } = await analyseRecorded(LISTED[0], { onlyTheStory: true });

  show({ games: [{ ...game, timeControl: null, playedAt: 1_797_000_000_000 }] });

  expect(rows()[0].querySelector(".game-row__details span").textContent).toEqual("Chess.com");
});
