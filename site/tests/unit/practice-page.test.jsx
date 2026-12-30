import { act, fireEvent, screen, within } from "@testing-library/react";
import { Chess } from "chess.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { DownloadError } from "@/engine/download.js";
import { useLibrary } from "@/hooks/useLibrary.js";
import { readAgain } from "@/library/background-reading.js";
import { findKinds, findParts } from "@/library/parts.js";
import { PracticePage } from "@/pages/PracticePage.jsx";
import { readPlayedOut, savePlayers } from "@/storage/saved.js";
import { countUse } from "@/usage/usage.js";
import { analyseRecorded, readableGames } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "./support/render-in-english.jsx";

vi.mock("@/engine/browser-engine.js", async (original) => ({ ...(await original()), createBrowserEngine: vi.fn() }));
vi.mock("@/hooks/useLibrary.js", () => ({ useLibrary: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({
  ...(await original()),
  countUse: vi.fn(),
  reportError: vi.fn(),
}));
vi.mock("@/library/background-reading.js", async (original) => ({ ...(await original()), readAgain: vi.fn() }));
vi.mock("@/library/opponent.js", async (original) => ({
  ...(await original()),
  chooseMove: (candidates) => candidates[0],
}));

const NEWEST = 1_797_000_000_000;
const BATCH = { id: 0, toRead: [], read: 0, total: 0, isNew: false };

let told;
let chance;
let evaluate;

beforeAll(async () => {
  const ids = readableGames().map(({ id }) => id);
  const recorded = await Promise.all(ids.slice(0, 24).map((id) => analyseRecorded(id, { onlyTheStory: true })));
  const players = { you: { name: "Somebody", rating: 1400 }, opponent: { name: "rookie", rating: 1410 } };
  const shared = { site: "chesscom", rated: true, timeControl: { initial: 180, increment: 0 }, players };
  told = recorded.map(({ game, analysis }, i) => ({ game: { ...game, ...shared, playedAt: NEWEST - i }, analysis }));
});

const toCp = (share) => Math.round(-Math.log(100 / share - 1) / 0.00368208);

function rememberSides() {
  const sides = new Map();
  return (fen) => {
    const turn = fen.split(" ")[1];
    const side = sides.get(fen) ?? turn;
    const moves = new Chess(fen).moves({ verbose: true });
    moves.forEach(({ after }) => sides.set(after, side));
    return { isPlayers: side === turn, moves };
  };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  localStorage.clear();
  sessionStorage.clear();
  savePlayers({ chesscom: "Somebody" });
  window.history.replaceState(null, "", "/practice");
  countUse.mockClear();
  chance = 80;
  const look = rememberSides();
  evaluate = vi.fn(async (fen) => {
    const { isPlayers, moves } = look(fen);
    return { cp: toCp(isPlayers ? chance : 100 - chance), mate: null, pv: [moves[0].lan] };
  });
  createBrowserEngine.mockImplementation(() => ({
    evaluate,
    rank: async (fen) => [await evaluate(fen)],
    stop: vi.fn(),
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
const firstMove = (fen) => new Chess(fen).moves({ verbose: true }).find(({ promotion }) => !promotion);

const firstPosition = () => {
  const { games, storyOf } = useLibrary.getMockImplementation()();
  const { parts, lowest } = findParts(findKinds(games, storyOf)[0], storyOf);
  return parts.find(({ part }) => part === lowest).candidates.find(({ goal }) => goal.name !== "win");
};

async function playFrom(fen) {
  const move = firstMove(fen);
  fireEvent.click(square(move.from), { detail: 0 });
  fireEvent.click(square(move.to), { detail: 0 });
  await settle();
  const answer = new Chess(move.after).moves({ verbose: true })[0];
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
  expect(screen.getByText("12 of 20 games analysed. Your ratings need 20.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Your games" })).toHaveAttribute("href", "/games");
});

test("offers another try when Stockfish couldn't be downloaded for the games", () => {
  open({ read: 3, engineProblem: "download" });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(readAgain).toHaveBeenCalled();
});

test("only offers a position once Stockfish has reached its goal", async () => {
  open();
  expect(heading()).toEqual("Checking this position");
  expect(within(card()).queryByRole("button")).toBeNull();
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
  expect(screen.getByText("Nothing to play out here.")).toBeVisible();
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
    expect(countUse.mock.calls.flat()).toEqual(expect.arrayContaining(["startPlay", "reachGoal"]));
  });

  test("stops at a move that lets it slip, and gives it back", async () => {
    const position = await start();
    const fen = position.game.positions[position.ply];
    chance = 15;

    const { move } = await playFrom(fen);

    expect(heading()).toContain(`${move.san} let it slip`);
    await press("Take it back");
    expect(heading()).toEqual(`Move 1 of ${position.goal.moves}`);

    await playFrom(fen);
    await press("Show a better move");
    expect(heading()).toContain(`${new Chess(fen).moves()[0]} was better`);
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

test("opens on the position that a game's page asked for", async () => {
  open();
  const { key } = firstPosition();
  document.body.replaceChildren();
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key })}`);
  open({ read: 5 });
  await settle();

  expect(query("position")).toEqual(key);
  expect(within(card()).getByRole("button", { name: "Play from here" })).toBeVisible();
  expect(screen.getByText("5 of 20 games analysed. Your ratings need 20.")).toBeVisible();
});

test("says so when the position that was asked for is too hard", async () => {
  chance = 20;
  open();
  const { key } = firstPosition();
  document.body.replaceChildren();
  window.history.replaceState(null, "", `/practice?${new URLSearchParams({ position: key })}`);
  open();
  await settle();

  expect(heading()).toEqual("This one is too hard");
  expect(within(card()).queryByRole("button", { name: "Play from here" })).toBeNull();
});
