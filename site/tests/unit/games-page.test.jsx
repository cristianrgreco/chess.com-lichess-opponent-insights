import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { useLibrary } from "@/hooks/useLibrary.js";
import { replaceQuery } from "@/hooks/useLocation.js";
import { loadOlder, retry } from "@/library/library.js";
import { GamesPage } from "@/pages/GamesPage.jsx";
import { describeAdvice } from "@/text/describe.js";
import { createText } from "@/text/index.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";
import { putEverythingOnScreen } from "./support/everything-on-screen.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/library/library.js", async (original) => ({ ...(await original()), loadOlder: vi.fn(), retry: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({ ...(await original()), countUse: vi.fn() }));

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
  putEverythingOnScreen();
});
afterEach(() => vi.unstubAllGlobals());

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

describe("before the games are read", () => {
  const blankCards = () => document.querySelectorAll("[aria-hidden] > .pattern");
  const cards = () => screen.queryAllByRole("button", { name: /\d games?/ });
  const blankButton = () => document.querySelector(".patterns .button--blank");
  const replayLink = () => screen.queryByRole("link", { name: "Replay your mistakes" });
  const analyseAll = async (ids) => {
    const analysed = await Promise.all(ids.map((id) => analyseRecorded(id, { onlyTheStory: true })));
    const games = analysed.map(({ game }, i) => ({ ...game, id: String(i), playedAt: 1_797_000_000_000 - i }));
    return { games, analyses: analysed.map(({ analysis }) => analysis) };
  };
  const openWith = ({ games, analyses }) => {
    const libraryWith = (read, changes) => ({
      ...LIBRARY,
      games,
      players: [["chesscom", "somebody"]],
      storyOf: ({ id }) => (Number(id) < read ? analyses[id] : undefined),
      ...changes,
    });
    useLibrary.mockReturnValue(libraryWith(0));
    const { rerender } = renderInEnglish(<GamesPage />);
    return (read, changes) => {
      useLibrary.mockReturnValue(libraryWith(read, changes));
      rerender(<GamesPage />);
    };
  };

  test.each([
    ["a new loss arrives", { read: 1 }, {}],
    ["the player tries again after a failed download", { read: 1, engineProblem: "download", losses: 1 }, {}],
  ])(
    "keeps the button that's already there, and its focus, when %s",
    async (_, { read: count, losses = 0, ...before }, after) => {
      const { games, analyses } = await analyseAll(LISTED.slice(0, 2));
      const all = [{ ...games[0], result: "drew", ending: "agreement" }, games[1]];
      const read = openWith({ games: all, analyses });
      read(count, { games: all.slice(0, 1 + losses), ...before });
      const button = replayLink();
      button.focus();

      read(count, after);

      expect(blankCards()).toHaveLength(4);
      expect(replayLink()).toBe(button);
      expect(button).toHaveFocus();
    },
  );

  test("shows the mistakes and the button in grey, without a number that isn't known", async () => {
    openWith(await analyseAll(LISTED));

    expect(screen.getByRole("heading", { name: "Your mistakes" })).toBeVisible();
    expect(screen.getByText("Sort by")).toBeInTheDocument();
    expect(blankCards()).toHaveLength(4);
    expect(blankButton()).toBeVisible();
    expect(cards()).toHaveLength(0);
    expect(replayLink()).toBeNull();
  });

  test("offers to replay mistakes only with the cards that show them, once every loss is read", async () => {
    const read = openWith(await analyseAll(LISTED));

    read(1);
    expect(replayLink()).toBeNull();
    expect(blankButton()).not.toHaveClass("button--hidden");
    expect(blankCards()).toHaveLength(4);

    read(LISTED.length);
    expect(replayLink()).toBeVisible();
    expect(blankButton()).toBeNull();
    expect(blankCards()).toHaveLength(0);
    expect(cards()).not.toHaveLength(0);
  });

  test.each([
    ["when only draws are read", { losses: 0 }, {}],
    ["after a failed download, when no card will come", { losses: 1 }, { engineProblem: "download" }],
  ])("offers to replay a mistake in a draw %s", async (_, { losses }, changes) => {
    const { games, analyses } = await analyseAll(LISTED.slice(0, 1 + losses));
    const read = openWith({
      games: [{ ...games[0], result: "drew", ending: "agreement" }, ...games.slice(1)],
      analyses,
    });
    expect(replayLink()).toBeNull();

    read(1, changes);

    expect(cards()).toHaveLength(0);
    expect(replayLink()).toBeVisible();
  });

  test("keeps the button's place, but nothing in it, when there's nothing to replay", async () => {
    const read = openWith(await analyseAll(["chesscom-047"]));
    expect(blankButton()).not.toHaveClass("button--hidden");

    read(1);

    expect(cards()).toHaveLength(1);
    expect(replayLink()).toBeNull();
    expect(blankButton()).toHaveClass("button--hidden");
  });

  test("leaves only an empty place for a player who only drew, without a mistake", async () => {
    const { games, analyses } = await analyseAll(["chesscom-047"]);
    const read = openWith({ games: [{ ...games[0], result: "drew", ending: "agreement" }], analyses });
    const section = document.querySelector(".patterns");
    expect(section).not.toHaveClass("patterns--empty");

    read(1);

    expect(section).toBeInTheDocument();
    expect(section).toHaveClass("patterns--empty");
  });

  test("keeps the cards when another loss is waiting to be read", async () => {
    const { games, analyses } = await analyseAll(LISTED);
    const read = openWith({ games: games.slice(1), analyses });
    read(LISTED.length);
    const shown = cards().length;

    read(LISTED.length, { games: [{ ...games[0], id: "99" }, ...games.slice(1)] });

    expect(blankCards()).toHaveLength(0);
    expect(cards()).toHaveLength(shown);
  });

  test("shows the cards after ten losses, without waiting for the rest", async () => {
    const [{ game, analysis }] = await Promise.all([analyseRecorded(LISTED[0], { onlyTheStory: true })]);
    const games = Array.from({ length: 12 }, (_, i) => ({ ...game, id: String(i), playedAt: 1_797_000_000_000 - i }));
    const read = openWith({ games, analyses: games.map(() => analysis) });

    read(9);
    expect(blankCards()).toHaveLength(4);

    read(10);
    expect(screen.getByRole("heading", { name: "Your mistakes in 10 losses" })).toBeVisible();
    expect(cards()).toHaveLength(1);
  });

  test("waits for nothing when the only loss is too short to be read", async () => {
    const { games, analyses } = await analyseAll(LISTED.slice(0, 1));

    openWith({ games: [{ ...games[0], moves: games[0].moves.slice(0, 2) }], analyses });

    expect(document.querySelector(".patterns")).toBeNull();
  });

  test.each(["download", "engine"])(
    "shows what was found before a problem with Stockfish (%s)",
    async (engineProblem) => {
      const read = openWith(await analyseAll(LISTED));

      read(3, { engineProblem });

      expect(blankCards()).toHaveLength(0);
      expect(cards()).not.toHaveLength(0);
    },
  );

  test("keeps the button's place for a loss that comes later and has nothing to replay", async () => {
    const { games, analyses } = await analyseAll(["chesscom-047"]);
    const won = { ...games[0], id: "9", result: "won", ending: "resignation" };
    const read = openWith({ games: [won], analyses });
    expect(document.querySelector(".patterns")).toBeNull();

    read(0, { games: [games[0], won] });
    expect(blankButton()).not.toHaveClass("button--hidden");

    read(1, { games: [games[0], won] });
    expect(blankButton()).toHaveClass("button--hidden");
  });

  test("keeps the place while Stockfish can be downloaded again, and not when it can't start", async () => {
    const read = openWith(await analyseAll(LISTED));

    read(0, { engineProblem: "download" });
    expect(blankCards()).toHaveLength(4);
    expect(blankButton()).toBeVisible();

    read(0, { engineProblem: "engine" });
    expect(document.querySelector(".patterns")).toBeNull();
  });
});

test("keeps the button's place when the chosen mistake has nothing to replay and others do", async () => {
  const analysed = await Promise.all(["chesscom-031", "chesscom-047"].map((id) => analyseRecorded(id)));
  const games = analysed.map(({ game }, i) => ({ ...game, id: String(i), playedAt: 1_797_000_000_000 - i }));
  window.history.replaceState(null, "", "/games?result=lost&pattern=clock");
  show({ games, players: [["chesscom", "somebody"]], storyOf: ({ id }) => analysed[id].analysis });

  expect(screen.getByRole("button", { name: /Lost only on the clock/ })).toHaveAttribute("aria-pressed", "true");
  expect(document.querySelector(".patterns .button--hidden")).toBeInTheDocument();
});

describe("when the order of the mistakes changes", () => {
  const LOST_LATER = ["chesscom-014", "chesscom-014"];
  let scrollIntoView;

  beforeEach(() => {
    scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  test.each([
    ["starts the row again from the most common", false, 0],
    ["leaves the row where it is for a card that the keyboard is on", true, 300],
  ])("%s", async (_, isFocused, scrolled) => {
    const analysed = await Promise.all(["chesscom-031", ...LOST_LATER].map((id) => analyseRecorded(id)));
    const games = analysed.map(({ game }, i) => ({ ...game, id: String(i), playedAt: 1_797_000_000_000 - i }));
    const libraryWith = (count) => ({
      ...LIBRARY,
      games: games.slice(0, count),
      players: [["chesscom", "somebody"]],
      storyOf: ({ id }) => analysed[id].analysis,
    });
    useLibrary.mockReturnValue(libraryWith(2));
    const { rerender } = renderInEnglish(<GamesPage />);
    const row = document.querySelector(".patterns__cards ul");
    row.scrollLeft = 300;
    const last = [...row.querySelectorAll("button")].at(-1);
    vi.spyOn(last, "matches").mockReturnValue(true);
    if (isFocused) fireEvent.focus(last);

    useLibrary.mockReturnValue(libraryWith(3));
    rerender(<GamesPage />);

    expect(row.querySelectorAll("button")).toHaveLength(1);
    expect(row.scrollLeft).toBe(scrolled);
  });
});

test("names what went wrong in each lost game when no mistake happened twice", async () => {
  const analysed = await Promise.all(["chesscom-031", "chesscom-014"].map((id) => analyseRecorded(id)));
  const games = analysed.map(({ game }, i) => ({ ...game, id: String(i), playedAt: 1_797_000_000_000 - i }));
  show({ games, players: [["chesscom", "somebody"]], storyOf: ({ id }) => analysed[id].analysis });

  expect(screen.getByRole("heading", { name: "Your mistakes in 2 losses" })).toBeVisible();
  expect(screen.getAllByRole("button", { name: /1 game/ })).toHaveLength(2);
});

test.each([
  ["one lost game", "/games", {}],
  ["only a draw", "/games", { result: "drew", ending: "agreement" }],
  ["a speed with a draw and no loss", "/games?speed=blitz", { result: "drew", ending: "agreement" }],
])("has the button to replay mistakes beside their heading with %s", async (_, address, changes) => {
  const { game, analysis } = await analyseRecorded(LISTED[0], { onlyTheStory: true });
  window.history.replaceState(null, "", address);
  show({
    games: [{ ...game, ...changes, playedAt: 1_797_000_000_000 }],
    players: [["chesscom", "somebody"]],
    storyOf: () => analysis,
  });

  const heading = screen.getByRole("heading", { name: /^Your mistakes/ });
  expect(within(heading.parentElement).getByRole("link", { name: "Replay your mistakes" })).toBeVisible();
});

describe("losses on a move that was played too fast", () => {
  const openLost = async (spentOnEach, { rating = null, address = "/games", onLichess = 0, ...first } = {}) => {
    const { game, analysis } = await analyseRecorded("chesscom-031", { onlyTheStory: true });
    const moments = analysis.moments.map((moment) => ({ ...moment, reason: { ...moment.reason, kind: "better" } }));
    const story = { ...analysis, moments };
    const players = { ...game.players, you: { ...game.players.you, rating } };
    const games = spentOnEach.map((spent, i) => ({
      ...game,
      id: String(i),
      site: i < spentOnEach.length - onLichess ? "chesscom" : "lichess",
      players,
      initial: 180,
      timeControl: { initial: 180, increment: 0 },
      moves: game.moves.map((move) => ({ ...move, spent, clock: 100 })),
      playedAt: 1_797_000_000_000 - i,
    }));
    const libraryWith = ({ read = games.length } = {}) => ({
      ...LIBRARY,
      games,
      players: [["chesscom", "somebody"]],
      storyOf: ({ id }) => (Number(id) < read ? story : undefined),
    });
    window.history.replaceState(null, "", address);
    const { rerender } = show(libraryWith(first));
    return {
      story,
      games,
      readAll() {
        useLibrary.mockReturnValue(libraryWith());
        rerender(<GamesPage />);
      },
    };
  };
  const card = (name) => screen.queryByRole("button", { name });
  const press = (name) => act(() => fireEvent.click(card(name)));
  const usesOf = (part) => countUse.mock.calls.flat().filter((name) => name === part).length;
  const names = () => [...document.querySelectorAll("button.pattern > b")].map(({ textContent }) => textContent);

  test("have a card of their own, which lists them and is counted", async () => {
    await openLost([2, 3, 20, 20, 20]);
    expect(card(/^A better move was there.*3 games/)).toBeVisible();
    expect(usesOf("seeHasty")).toBe(1);

    press(/^Moved too fast.*2 games/);

    expect(rows()).toHaveLength(2);
    expect([usesOf("choosePattern"), usesOf("chooseHasty"), usesOf("seeHasty")]).toEqual([1, 1, 1]);
  });

  test("each get a tip about their speed on their own page", async () => {
    const { games, story } = await openLost([2, 3]);

    expect(describeAdvice(createText("en"), games[1], story)).toMatch(/ in 3 seconds, with 1:40 left\./);
  });

  test("have no card beside the one that compares rushed mistakes with the average", async () => {
    await openLost(Array(12).fill(2), { rating: 1500 });

    expect(names()).toContain("Rushed mistakes");
    expect(names()).not.toContain("Moved too fast");
  });

  test.each([
    ["nobody touches it", () => {}],
    ["it was pressed twice", () => [press(/^Moved too fast/), press(/^Moved too fast/)]],
  ])("keep their card, and its focus, when the comparison comes after it and %s", async (_, touch) => {
    const { readAll } = await openLost(Array(12).fill(2), { rating: 1500, read: 11 });
    act(() => card(/^Moved too fast/).focus());
    const focused = document.activeElement;

    touch();
    readAll();
    touch();

    expect(names()[0]).toEqual("Moved too fast");
    expect(names()).toContain("Rushed mistakes");
    expect(document.activeElement).toBe(focused);
    expect(focused).toBeInTheDocument();
  });

  test("have a card for the site that has no comparison, and still none beside the comparison after that", async () => {
    await openLost(Array(12).fill(2), { rating: 1500, onLichess: 2 });
    const choose = (site) => act(() => replaceQuery({ site }));
    const TOLD = "Rushed mistakes";
    const HASTY = "Moved too fast";
    const cardsAbout = () => names().filter((name) => [TOLD, HASTY].includes(name));
    expect(cardsAbout()).toEqual([TOLD]);

    choose("lichess");
    expect(cardsAbout()).toEqual([HASTY]);

    choose(null);
    expect(cardsAbout()).toEqual([TOLD]);
  });

  test("keep their card, and its focus, when it came after the player let the comparison go", async () => {
    const { readAll } = await openLost(Array(12).fill(2), { rating: 1500, read: 11, address: "/games?pattern=rushed" });
    expect(names()).not.toContain("Moved too fast");
    press(/^Rushed mistakes/);
    const came = card(/^Moved too fast/);
    act(() => came.focus());

    readAll();

    expect(names()).toContain("Rushed mistakes");
    expect(came).toBeInTheDocument();
    expect(came).toHaveFocus();
  });

  test("keep their card when the player comes back to the list with it chosen, and lets it go", async () => {
    await openLost(Array(12).fill(2), { rating: 1500, address: "/games?pattern=hasty&result=lost" });
    const chosen = card(/^Moved too fast/);

    press(/^Moved too fast/);

    expect(chosen).toBeInTheDocument();
    expect(chosen).toHaveAttribute("aria-pressed", "false");
  });
});

describe("compared with the player's level", () => {
  const behind = async (count) => {
    const { game, analysis } = await analyseRecorded("chesscom-031");
    const moves = Array.from({ length: 40 }, (_, i) => ({ ...game.moves[i], clock: i % 2 === 0 ? 60 : 90 }));
    const timeControl = { initial: 180, increment: 0 };
    const players = { ...game.players, you: { ...game.players.you, rating: null } };
    const slow = { ...game, moves, timeControl, players, initial: 180 };
    const games = Array.from({ length: count }, (_, i) => ({
      ...slow,
      id: String(i),
      playedAt: 1_797_000_000_000 - i,
    }));
    return { games, analysis, players: [["chesscom", "somebody"]] };
  };
  const card = () => screen.queryByRole("button", { name: /^Behind on the clock/ });

  test("shows it with the list, before any game is read, and keeps the mistakes grey beside it", async () => {
    const { games, players, analysis } = await behind(10);
    show({ games, players });

    expect(card()).toHaveTextContent("Behind on the clock You 10 of 10 Average 5 of 10 You had less time at move 20.");
    expect(screen.getByRole("heading", { name: "Your play" })).toBeVisible();
    expect(document.querySelectorAll(".pattern[aria-hidden]")).toHaveLength(4);

    cleanup();
    show({ games, players, storyOf: () => analysis });
    expect(card()).toBeVisible();
    expect(screen.getByRole("button", { name: /10 losses/ })).toBeVisible();
  });

  test("still puts it first when the other site's games show it, while the mistakes are grey", async () => {
    const { games, players, analysis } = await behind(20);
    const both = { players, storyOf: () => undefined };
    const { rerender } = show({ ...both, games: games.slice(0, 5) });
    expect(card()).toBeNull();

    useLibrary.mockReturnValue({ ...LIBRARY, ...both, games });
    rerender(<GamesPage />);
    expect(document.querySelector(".patterns li button")).toBe(card());

    useLibrary.mockReturnValue({ ...LIBRARY, ...both, games, storyOf: () => analysis });
    rerender(<GamesPage />);
    expect(document.querySelector(".patterns li button")).toBe(card());
    expect(screen.getByRole("heading", { name: "Your play" })).toBeVisible();
  });

  test("lists the games that it counted when it's pressed", async () => {
    const { games, players } = await behind(11);
    const ahead = {
      ...games[10],
      moves: games[10].moves.map((move, i) => ({ ...move, clock: i % 2 === 0 ? 90 : 60 })),
    };
    show({ games: [...games.slice(0, 10), ahead], players });
    expect(rows()).toHaveLength(11);

    act(() => fireEvent.click(card()));

    expect(card()).toHaveAttribute("aria-pressed", "true");
    expect(rows()).toHaveLength(10);
  });

  test("counts pressing it apart from pressing a mistake", async () => {
    const { games, players, analysis } = await behind(10);
    show({ games, players, storyOf: () => analysis });

    act(() => fireEvent.click(card()));
    act(() => fireEvent.click(card()));
    act(() => fireEvent.click(screen.getByRole("button", { name: /10 losses/ })));

    const uses = countUse.mock.calls.flat();
    expect(uses.filter((name) => name.startsWith("choose"))).toEqual([
      "chooseAverage",
      "chooseAverage",
      "choosePattern",
    ]);
    expect(uses.filter((name) => name === "seeAverage")).toHaveLength(1);
  });

  describe("with what Stockfish found", () => {
    const names = () => [...document.querySelectorAll("button.pattern > b")].map(({ textContent }) => textContent);
    const openRead = async (read, { listed = 30, address = "/games", ...first } = {}) => {
      const { games, analysis, players } = await behind(45);
      const even = games.map((game) => ({ ...game, moves: game.moves.map((move) => ({ ...move, clock: 60 })) }));
      const worse = {
        ...analysis,
        chances: analysis.chances.map((chance, i) => (i === 20 ? 30 : Math.min(chance, 80))),
      };
      const libraryWith = (read, { listed, drawn, ...changes }) => ({
        ...LIBRARY,
        games: even.slice(0, listed).map((game) => ({ ...game, ...drawn })),
        players,
        storyOf: ({ id }) => (Number(id) < read ? worse : undefined),
        ...changes,
      });
      window.history.replaceState(null, "", address);
      const { rerender } = show(libraryWith(read, { listed, ...first }));
      return (read, { listed = 30, ...changes } = {}) => {
        useLibrary.mockReturnValue(libraryWith(read, { listed, ...changes }));
        rerender(<GamesPage />);
      };
    };
    const opening = () => screen.queryByRole("button", { name: /^Worse after the opening/ });

    test("starts with it when the games had been read before", async () => {
      await openRead(30);

      expect(names()).toEqual(["Worse after the opening", expect.any(String)]);
      expect(screen.getByRole("heading", { name: "Your play" })).toBeVisible();
    });

    test("waits for every game, because lost ones are read first, and then moves nothing", async () => {
      const read = await openRead(0);

      read(29);
      expect(names()).toHaveLength(1);
      const [mistake] = names();

      read(30);
      expect(names()).toEqual([mistake, "Worse after the opening"]);
      expect(screen.getByRole("heading", { name: "Your mistakes in 30 losses" })).toBeVisible();
      expect(screen.getByRole("button", { name: /30 games/ })).toBeVisible();
    });

    test("keeps what it counted, in its place, while older games are read", async () => {
      const read = await openRead(30);
      const before = names();

      read(40, { listed: 45 });
      expect(names()).toEqual(before);
      expect(opening()).toHaveTextContent("You 30 of 30 Average 15 of 30");

      read(45, { listed: 45 });
      expect(names()).toEqual(before);
      expect(opening()).toHaveTextContent("You 45 of 45");
    });

    test("puts what only older games show after the mistakes", async () => {
      const read = await openRead(9, { listed: 9 });
      const [mistake] = names();
      expect(opening()).toBeNull();

      read(45, { listed: 45 });

      expect(names()).toEqual([mistake, "Worse after the opening"]);
    });

    test("waits for the next visit when there's no row that it could join", async () => {
      const drawn = { result: "drew", ending: "agreement" };
      const read = await openRead(0, { drawn });

      read(30, { drawn });
      expect(opening()).toBeNull();

      cleanup();
      await openRead(30, { drawn });
      expect(names()).toEqual(["Worse after the opening"]);
      expect(screen.getByRole("heading", { name: "Your play" })).toBeVisible();
    });

    test("says nothing about part of the games when Stockfish fails", async () => {
      await openRead(20, { engineProblem: "download" });

      expect(opening()).toBeNull();
    });

    test("has grey numbers when a link chose it before the games were read", async () => {
      const read = await openRead(10, { address: "/games?pattern=opening" });
      expect(opening()).not.toHaveTextContent(/\d of/);
      expect(opening().querySelectorAll(".blank")).toHaveLength(2);

      read(30);

      expect(opening()).toHaveTextContent("You 30 of 30");
      expect(opening().querySelector(".blank")).toBeNull();
    });

    test("lists the games that it counted", async () => {
      await openRead(30);
      const [opening] = screen.getAllByRole("button", { name: /^Worse after the opening/ });

      act(() => fireEvent.click(opening));

      expect(opening).toHaveAttribute("aria-pressed", "true");
      expect(rows()).toHaveLength(30);
    });
  });

  test("shows nothing for a few games", async () => {
    show(await behind(9));

    expect(card()).toBeNull();
    expect(screen.getByRole("heading", { name: /^Your mistakes/ })).toBeVisible();
  });
});

describe("with a site or a speed chosen", () => {
  const replayLink = () => screen.queryByRole("link", { name: /^Replay/ });
  const openAt = async (address, { isRead = true } = {}) => {
    const analysed = await Promise.all(["chesscom-031", "chesscom-034"].map((id) => analyseRecorded(id)));
    const [blitz, rapid] = analysed.map(({ game }, i) => ({ ...game, id: String(i), playedAt: 1_797_000_000_000 - i }));
    const won = { ...blitz, site: "lichess", id: "2", result: "won", ending: "resignation" };
    window.history.replaceState(null, "", address);
    show({
      games: [blitz, rapid, won],
      players: [["chesscom", "somebody"]],
      storyOf: ({ id }) => (isRead ? (analysed[id] ?? analysed[0]).analysis : undefined),
    });
  };

  test.each([
    ["/games", "/practice"],
    ["/games?speed=blitz", "/practice?speed=blitz"],
    ["/games?site=chesscom&speed=rapid", "/practice?site=chesscom&speed=rapid"],
    ["/games?result=won&ending=time", "/practice"],
    ["/games?speed=blitz&pattern=threat&result=lost", "/practice?pattern=threat&speed=blitz"],
  ])("replays the mistakes that the cards at %s count", async (address, replayed) => {
    await openAt(address);

    expect(replayLink()).toHaveAttribute("href", replayed);
  });

  test.each([
    ["site", { site: "lichess" }, "/games?site=chesscom", { site: "lichess" }],
    ["speed", { timeControl: { initial: 600, increment: 0 } }, "/games?speed=blitz", { speed: "rapid" }],
  ])("waits again for the cards of a %s whose losses aren't read yet", async (_, other, address, choice) => {
    const { game, analysis } = await analyseRecorded("chesscom-031");
    const listed = [
      { ...game, id: "0" },
      { ...game, ...other, id: "1", result: "drew", ending: "agreement" },
      { ...game, ...other, id: "2" },
    ];
    window.history.replaceState(null, "", address);
    show({
      games: listed.map((each, i) => ({ ...each, playedAt: 1_797_000_000_000 - i })),
      players: [["chesscom", "somebody"]],
      storyOf: ({ id }) => (id === "2" ? undefined : analysis),
    });
    expect(replayLink()).toBeVisible();

    act(() => replaceQuery(choice));

    expect(replayLink()).toBeNull();
    expect(document.querySelector(".patterns .button--blank")).not.toHaveClass("button--hidden");
  });

  test.each([
    ["read", true],
    ["still to be read", false],
  ])("has nothing to replay on a site with only wins, with the other site's losses %s", async (_, isRead) => {
    await openAt("/games?site=lichess", { isRead });

    expect(replayLink()).toBeNull();
    expect(document.querySelector(".patterns")).toHaveClass("patterns--empty");
    expect(document.querySelector(".patterns .button--hidden")).toBeInTheDocument();
  });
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

test("counts only the games it lists when a mistake is chosen", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const stories = new Map(analysed.map(({ game, analysis }) => [game, analysis]));
  const games = [...stories.keys()].map((game, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const storyOf = ({ id }) => [...stories].find(([game]) => game.id === id)[1];
  const lost = games.filter(({ result }) => result === "lost").length;
  show({ games, storyOf, players: [["chesscom", "somebody"]] });
  const lostButton = () => within(screen.getByRole("group", { name: "Result" })).getByRole("button", { name: /^Lost/ });
  expect(lostButton()).toHaveTextContent(`Lost${lost}`);
  expect(screen.getByRole("heading", { name: `Your mistakes in ${lost} losses` })).toBeVisible();

  const [mistake] = document.querySelectorAll(".pattern");
  fireEvent.click(mistake);

  expect(mistake).toHaveAttribute("aria-pressed", "true");
  expect(rows().length).toBeLessThan(lost);
  expect(lostButton()).toHaveTextContent(`Lost${rows().length}`);

  fireEvent.click(mistake);
  expect(rows()).toHaveLength(LISTED.length);
});

test("counts mistakes only in the games that the site and speed leave", async () => {
  const analysed = await Promise.all(LISTED.map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const [first, ...others] = analysed.map(({ game }, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
  const games = [{ ...first, site: "lichess", id: "abcd1234", speed: "rapid" }, ...others];
  const stories = new Map(games.map(({ id }, i) => [id, analysed[i].analysis]));
  const storyOf = ({ id }) => stories.get(id);
  const lost = games.filter(({ result }) => result === "lost");
  const openAt = (address) => {
    cleanup();
    window.history.replaceState(null, "", address);
    show({ games, storyOf, players: [["chesscom", "somebody"]] });
    return screen.getByRole("heading", { name: /^Your mistakes/ });
  };

  expect(lost).toContain(games[0]);
  expect(openAt("/games")).toHaveTextContent(`in ${lost.length} losses`);
  expect(openAt("/games?site=chesscom")).toHaveTextContent(`in ${lost.length - 1} losses`);
});

describe("with a mistake chosen in the address", () => {
  const KING = "Let them at your king";
  const openAt = async (address, { isAnalysed = true, ids = LISTED } = {}) => {
    const analysed = await Promise.all(ids.map((id) => analyseRecorded(id, { onlyTheStory: true })));
    const games = analysed.map(({ game }, i) => ({ ...game, playedAt: 1_797_000_000_000 - i }));
    const storyOf = ({ id }) => (isAnalysed ? analysed.find(({ game }) => game.id === id).analysis : undefined);
    window.history.replaceState(null, "", address);
    show({ games, storyOf, players: [["chesscom", "somebody"]] });
    return document.querySelector(".pattern[aria-pressed=true]")?.textContent ?? null;
  };

  test("keeps it in view when four others are more common", async () => {
    const { game, analysis } = await analyseRecorded(LISTED[0], { onlyTheStory: true });
    const reasons = ["pieceLeft", "ignoredThreat", "fork", "missesPiece"].flatMap((kind) => [kind, kind]);
    const stories = new Map(
      reasons.map((kind, i) => [
        String(i),
        { ...analysis, moments: [{ ...analysis.moments.find(({ isTurn }) => isTurn), mine: false, reason: { kind } }] },
      ]),
    );
    const games = reasons.map((_, i) => ({ ...game, result: "lost", id: String(i), playedAt: 1_797_000_000_000 - i }));
    window.history.replaceState(null, "", "/games?pattern=king&result=lost");
    show({ games, storyOf: ({ id }) => stories.get(id), players: [["chesscom", "somebody"]] });

    expect(document.querySelectorAll(".pattern")).toHaveLength(4);
    expect(document.querySelector(".pattern[aria-pressed=true]")).toHaveTextContent(KING);
  });

  test("keeps it in view when there are too few losses to tell the others", async () => {
    expect(await openAt("/games?pattern=king&result=lost", { ids: LISTED.slice(0, 1) })).toContain(KING);
  });

  test("waits for a first analysis, because no share of nothing can be drawn", async () => {
    const chosen = await openAt("/games?pattern=king&result=lost", { ids: LISTED.slice(0, 1), isAnalysed: false });

    expect(chosen).toBeNull();
  });

  test("ignores one that it doesn't know", async () => {
    expect(await openAt("/games?pattern=nonsense")).toBeNull();
    expect(rows()).toHaveLength(LISTED.length);
    expect(screen.getByRole("link", { name: /Replay your mistakes/ })).toHaveAttribute("href", "/practice");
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
