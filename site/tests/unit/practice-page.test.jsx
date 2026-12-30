import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { Chess } from "chess.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { holdReading, readAgain } from "@/library/background-reading.js";
import { findKinds, findParts } from "@/library/parts.js";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { readPlayedOut, savePlayers } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";
import { fenOf } from "./support/fen-of.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({
  ...(await original()),
  countUse: vi.fn(),
  reportError: vi.fn(),
}));
vi.mock("@/library/background-reading.js", async (original) => ({
  ...(await original()),
  holdReading: vi.fn(),
  readAgain: vi.fn(),
}));
vi.mock("@/library/opponent.js", async (original) => ({
  ...(await original()),
  chooseMove: (candidates) => candidates[0],
}));

const NEWEST = 1_797_000_000_000;
const BATCH = { id: 0, toRead: [], read: 0, total: 0, isNew: false };

let told;
let chance;
let evaluate;
let stop;

beforeAll(async () => {
  const ids = readableGames().map(({ id }) => id);
  const recorded = await Promise.all(ids.slice(0, 24).map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const players = { you: { name: "Somebody", rating: 1400 }, opponent: { name: "rookie", rating: 1410 } };
  const shared = { site: "chesscom", rated: true, timeControl: { initial: 180, increment: 0 }, players };
  told = recorded.map(({ game, analysis }, i) => ({ game: { ...game, ...shared, playedAt: NEWEST - i }, analysis }));
});

const toCp = (share) => Math.round(-Math.log(100 / share - 1) / 0.00368208);

function moveFrom(fen) {
  const moves = new Chess(fen).moves({ verbose: true }).filter(({ promotion }) => !promotion);
  return moves[Number(fen.split(" ")[5]) % moves.length];
}

function rememberSides() {
  const sides = new Map();
  return (fen) => {
    const turn = fen.split(" ")[1];
    const side = sides.get(fen) ?? turn;
    const moves = new Chess(fen).moves({ verbose: true });
    moves.forEach(({ after }) => sides.set(after, side));
    return side === turn;
  };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  localStorage.clear();
  sessionStorage.clear();
  savePlayers({ chesscom: "Somebody" });
  window.history.replaceState(null, "", "/practice");
  countUse.mockClear();
  holdReading.mockReset().mockReturnValue(() => {});
  chance = 80;
  const look = rememberSides();
  stop = vi.fn();
  evaluate = vi.fn(async (asked) => {
    const fen = fenOf(asked);
    return { cp: toCp(look(fen) ? chance : 100 - chance), mate: null, pv: [moveFrom(fen).lan] };
  });
  createBrowserEngine.mockImplementation(() => ({
    evaluate,
    rank: async (fen) => [await evaluate(fen)],
    stop,
  }));
});
afterEach(() => vi.useRealTimers());

function open(change = {}) {
  const games = told.map(({ game }) => game);
  const stories = new Map(told.map(({ game, analysis }) => [game, analysis]));
  useLibrary.mockReturnValue({
    games,
    storyOf: (game) => stories.get(game),
    read: games.length,
    readable: games.length,
    isChecking: false,
    areStoriesReady: true,
    engineProblem: null,
    batch: BATCH,
    ...change,
  });
  return renderInEnglish(<PracticePage />);
}

const card = () => document.querySelector(".card");
const heading = () => within(card()).getByRole("heading").textContent;
const settle = (ms = 3000) => act(async () => vi.advanceTimersByTimeAsync(ms));
const press = async (name) => {
  fireEvent.click(within(card()).getByRole("button", { name }));
  await settle();
};
const query = (name) => new URLSearchParams(window.location.search).get(name);
const square = (name) => document.querySelector(`.board__squares button[aria-label^="${name}"]`);

const firstPosition = () => {
  const { games, storyOf } = useLibrary.getMockImplementation()();
  const { parts, lowest } = findParts(findKinds(games, storyOf)[0], storyOf);
  return parts.find(({ part }) => part === lowest).candidates.find(({ goal }) => goal.name !== "win");
};

async function playFrom(fen) {
  const move = moveFrom(fen);
  fireEvent.click(square(move.from), { detail: 0 });
  square(move.to).focus();
  fireEvent.click(square(move.to), { detail: 0 });
  await settle();
  const answer = moveFrom(move.after);
  return { move, answer, fen: answer?.after };
}

test("waits for all games on a first visit, because the lost ones are read first", () => {
  const { rerender } = open({ read: 15 });
  expect(screen.getByRole("heading", { name: "Practice" })).toBeVisible();
  expect(screen.getByText(/^Your games are being analysed/)).toBeVisible();

  useLibrary.mockReturnValue({ ...useLibrary.mock.results[0].value, read: 23 });
  rerender(<PracticePage />);
  expect(document.querySelector(".part-picker")).toBeNull();

  useLibrary.mockReturnValue({ ...useLibrary.mock.results[0].value, read: 24 });
  rerender(<PracticePage />);
  expect(document.querySelector(".part-picker")).not.toBeNull();
});

test("stays while a few new games are read", () => {
  open({ read: 22 });
  expect(document.querySelector(".part-picker")).not.toBeNull();
});

test("says how many games are missing", () => {
  open({ games: told.slice(0, 12).map(({ game }) => game), read: 12, readable: 12 });
  expect(screen.getByText("Your ratings need 20 rated games with a clock. You have 12 so far.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Your games" })).toHaveAttribute("href", "/games");
});

test("offers another try when Stockfish couldn't be downloaded for the games", () => {
  open({ read: 3, engineProblem: "download" });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(readAgain).toHaveBeenCalled();
});

test("only offers a position once Stockfish has reached its goal", async () => {
  open();
  const waiting = within(card()).getByRole("button", { name: "Checking…" });
  expect(waiting).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(waiting);
  expect(query("play")).toBeNull();
  expect(document.querySelector(".board__squares button")).toBeNull();

  await settle();

  expect(within(card()).getByRole("button", { name: "Play from here" })).toBeVisible();
  expect(card()).toHaveTextContent("Stockfish has played it out, so it can be done.");
  expect(document.querySelector(".board__squares button")).not.toBeNull();
});

test("leaves out the positions that Stockfish couldn't do either, and remembers them", async () => {
  chance = 20;
  const { unmount } = open();
  await settle(20_000);
  expect(screen.getByText("Nothing to play out here")).toBeVisible();
  unmount();
  evaluate.mockClear();

  open();
  await settle();
  expect(evaluate).not.toHaveBeenCalled();
});

test("offers another try when Stockfish can't be downloaded for the check", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  evaluate.mockRejectedValueOnce(new DownloadError("Failed to fetch"));
  open();
  await settle();
  expect(heading()).toEqual("Couldn’t download Stockfish");

  await press("Try again");

  expect(within(card()).getByRole("button", { name: "Play from here" })).toBeVisible();
});

describe("playing a position out", () => {
  const start = async () => {
    open();
    await settle();
    const position = firstPosition();
    await press("Play from here");
    return position;
  };

  test("reaches the goal after its moves, and says so", async () => {
    const position = await start();
    const { moves, chance: aim } = position.goal;
    expect(heading()).toEqual(`Move 1 of ${moves}`);
    expect(card()).toHaveTextContent(`Goal: ${aim}% or more.`);
    expect(within(card()).getByRole("heading")).toHaveFocus();

    let fen = position.game.positions[position.ply];
    const first = await playFrom(fen);
    fen = first.fen;
    expect(heading()).toEqual(`Move 2 of ${moves}`);
    const announced = [...document.querySelectorAll("[aria-live]")].map(({ textContent }) => textContent).join(" ");
    expect(announced).toContain(`The computer played`);
    expect(announced).toContain(first.answer.san);
    for (let i = 1; i < moves; i++) fen = (await playFrom(fen)).fen;

    expect(document.querySelector(".card .mark--good")).not.toBeNull();
    expect(card()).toHaveTextContent(`80% after ${moves} moves.`);
    expect([...readPlayedOut()]).toEqual([position.key]);
    expect(within(card()).getByRole("heading")).toHaveFocus();
    expect(countUse.mock.calls.flat()).toEqual(expect.arrayContaining(["startPlay", "reachGoal"]));
  });

  test("stops at a move that lets it slip, and gives it back", async () => {
    const position = await start();
    const fen = position.game.positions[position.ply];
    chance = 15;

    const { move } = await playFrom(fen);

    expect(heading()).toContain(`${move.san} let it slip`);
    expect(within(card()).getByRole("heading")).toHaveFocus();
    await press("Take it back");
    expect(heading()).toEqual(`Move 1 of ${position.goal.moves}`);

    await playFrom(fen);
    await press("Show a better move");
    expect(heading()).toContain(`${moveFrom(fen).san} was better`);
    expect(document.querySelectorAll(".arrow")).toHaveLength(1);
  });

  test("goes on after a slip if the player wants to, and isn't done when it's missed", async () => {
    const position = await start();
    chance = 15;
    let { fen } = await playFrom(position.game.positions[position.ply]);
    await press("Play on");
    for (let i = 1; i < position.goal.moves; i++) fen = (await playFrom(fen)).fen;

    expect(document.querySelector(".card .mark--good")).toBeNull();
    expect(readPlayedOut().size).toEqual(0);
    chance = 80;
    await press("Play it again");
    expect(heading()).toEqual(`Move 1 of ${position.goal.moves}`);
  });

  test("offers another try when the computer couldn't move", async () => {
    vi.spyOn(console, "error").mockReturnValue();
    const position = await start();
    evaluate.mockRejectedValueOnce(new DownloadError("Failed to fetch"));
    await playFrom(position.game.positions[position.ply]);
    expect(heading()).toEqual("Couldn’t download Stockfish");

    await press("Try again");

    expect(heading()).toEqual(`Move 2 of ${position.goal.moves}`);
  });

  test("keeps the keyboard on the board while the computer thinks", async () => {
    const position = await start();
    const { from, to } = moveFrom(position.game.positions[position.ply]);
    fireEvent.click(square(from), { detail: 0 });
    square(to).focus();
    fireEvent.click(square(to), { detail: 0 });

    expect(square(to)).toHaveFocus();
    expect(document.querySelector(".square--movable")).toBeNull();
    await settle();
    expect(square(to)).toHaveFocus();
  });

  test("gets a stronger computer after a win, which stays through the next try", async () => {
    const position = await start();
    let fen = position.game.positions[position.ply];
    for (let i = 0; i < position.goal.moves; i++) fen = (await playFrom(fen)).fen;
    expect(screen.getByText("1450")).toBeVisible();
    const entries = window.history.length;

    await press("Now against a 1550");
    await playFrom(position.game.positions[position.ply]);

    expect(screen.getByText("1550")).toBeVisible();
    expect(window.history.length).toEqual(entries);
  });

  test("reads no games while a position is played, and stops the computer afterwards", async () => {
    const release = vi.fn();
    holdReading.mockReturnValue(release);
    await start();
    expect(holdReading).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
    stop.mockClear();

    await press("Practice");

    expect(release).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalled();
  });

  test("goes back to the same position", async () => {
    const position = await start();
    await playFrom(position.game.positions[position.ply]);

    await press("Practice");

    expect(query("position")).toEqual(position.key);
    expect(within(card()).getByRole("button", { name: "Play from here" })).toBeVisible();
    expect(within(card()).getByRole("heading")).toHaveFocus();
  });
});

test("keeps the focus on the part that was chosen", async () => {
  open();
  await settle();
  const endgame = screen.getByRole("button", { name: /^Endgame/ });
  endgame.focus();
  fireEvent.click(endgame);
  await settle();

  expect(query("part")).toEqual("endgame");
  expect(screen.getByRole("button", { name: /^Endgame/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: /^Endgame/ })).toHaveFocus();
});

test("plays the position that a game's page asked for, as soon as it's checked", async () => {
  open();
  const { key, goal } = firstPosition();
  cleanup();
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key, play: "1" })}`);
  open({ read: 5 });
  expect(screen.getByText("Your ratings will be here once your games are analysed.")).toBeVisible();
  await settle();

  expect(query("position")).toEqual(key);
  expect(heading()).toEqual(`Move 1 of ${goal.moves}`);
});

function openWithBothSites() {
  const lichess = told.map(({ game, analysis }, i) => ({
    analysis,
    game: {
      ...game,
      site: "lichess",
      id: `li${i}`,
      players: { ...game.players, you: { name: "Somebody", rating: 1620 } },
    },
  }));
  const all = [...told, ...lichess];
  const stories = new Map(all.map(({ game, analysis }) => [game, analysis]));
  open({
    games: all.map(({ game }) => game),
    storyOf: (game) => stories.get(game),
    read: all.length,
    readable: all.length,
  });
}
const gameTypes = () => screen.getByRole("combobox", { name: "Game types" });

test("keeps the focus on the game types, also when a part turns out to have nothing to play", async () => {
  openWithBothSites();
  chance = 20;
  gameTypes().focus();
  await settle(60_000);
  expect(heading()).toEqual("Nothing to play out here");
  expect(gameTypes()).toHaveFocus();

  chance = 80;
  fireEvent.change(gameTypes(), { target: { value: "lichess-blitz" } });
  await settle();
  expect(gameTypes()).toHaveFocus();
});

test("says how often a position was reached, also on the way back from playing it", async () => {
  const twice = told.map(({ game, analysis }) => ({ analysis, game: { ...game, id: `again-${game.id}` } }));
  const all = [...told, ...twice];
  const stories = new Map(all.map(({ game, analysis }) => [game, analysis]));
  open({
    games: all.map(({ game }) => game),
    storyOf: (game) => stories.get(game),
    read: all.length,
    readable: all.length,
  });
  await settle();
  expect(card()).toHaveTextContent("You’ve had this position in 2 games.");
  await press("Play from here");
  await press("Practice");
  expect(card()).toHaveTextContent("You’ve had this position in 2 games.");
});

test("takes the game type along to the mistakes and to the rating that the parts are compared with", async () => {
  openWithBothSites();
  await settle();
  const title = () => document.querySelector(".part-picker__title").textContent;
  const mistakes = () => document.querySelector(".mistake-list a").getAttribute("href");
  expect(title()).toEqual("Each part of your game, compared with your 1400 in Chess.com blitz");
  expect(card()).toHaveTextContent(/plays like a 1450 on Chess\.com|beat a computer that plays like a \d+ on/);
  expect(mistakes()).not.toContain("site=");

  fireEvent.change(gameTypes(), { target: { value: "lichess-blitz" } });
  await settle();

  expect(title()).toEqual("Each part of your game, compared with your 1620");
  expect(mistakes()).toMatch(/^\/games\?site=lichess&speed=blitz&result=lost&pattern=/);
});

test("goes on checking a position while the games around it are read, and holds them until it's done", async () => {
  const release = vi.fn();
  holdReading.mockReturnValue(release);
  open();
  const { key, game, ply } = firstPosition();
  cleanup();
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key })}`);
  evaluate.mockClear();
  holdReading.mockClear();
  release.mockClear();
  const { rerender } = open({ read: 5 });
  expect(holdReading).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 5; i++) {
    const { storyOf, ...known } = useLibrary.getMockImplementation()();
    useLibrary.mockReturnValue({ ...known, storyOf: (one) => storyOf(one) });
    rerender(<PracticePage />);
    await settle(1);
  }
  await settle();

  expect(evaluate.mock.calls.filter(([fen]) => fen === game.positions[ply])).toHaveLength(1);
  expect(release).toHaveBeenCalledTimes(1);
  expect(within(card()).getByRole("button", { name: "Play from here" })).toBeVisible();
});

test("gives the keyboard back to the page after leaving a position that started at once", async () => {
  open();
  const { key } = firstPosition();
  cleanup();
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key, play: "1" })}`);
  open();
  await settle();
  const back = within(card()).getByRole("button", { name: "Practice" });
  back.focus();
  await press("Practice");
  expect(within(card()).getByRole("heading")).toHaveFocus();
});

test("goes on reading the games when a position couldn't be checked", async () => {
  vi.spyOn(console, "error").mockReturnValue();
  open();
  const { key } = firstPosition();
  cleanup();
  const release = vi.fn();
  holdReading.mockReset().mockReturnValue(release);
  evaluate.mockRejectedValueOnce(new DownloadError("Failed to fetch"));
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key })}`);
  open({ read: 5 });
  await settle();
  expect(heading()).toEqual("Couldn’t download Stockfish");
  expect(release).toHaveBeenCalledTimes(1);
  expect(holdReading).toHaveBeenCalledTimes(1);
});

test("says so when the position that was asked for is too hard", async () => {
  chance = 20;
  open();
  const { key } = firstPosition();
  cleanup();
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key })}`);
  open();
  await settle();

  expect(heading()).toEqual("This one is too hard");
  expect(within(card()).queryByRole("button", { name: "Play from here" })).toBeNull();
});
