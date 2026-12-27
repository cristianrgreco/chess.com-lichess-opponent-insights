import "@/chesscom/page-board.iife.js";
import { isChesscomGameOver, isPlayingOnChesscom, readFinishedChesscomGame } from "@/chesscom/finished-game.js";
import { finishedGame, readChesscomEnd, writeChesscomModal, writeChesscomMoves } from "../../finished-games.js";
import {
  enterFocusMode,
  enterTheatreMode,
  finishOnBoard,
  loadPage,
  signIn,
  turnChesscomBoard,
} from "../page-fixtures.js";

const LOCATION = { pathname: "/game/live/123456789" };

function loadFinishedPage(game, { modal = true, language = "en", change = (end) => end } = {}) {
  const end = change(readChesscomEnd(game));
  const opposite = game.side === "white" ? "black" : "white";
  const page = loadPage("chesscom-game.html", (html) =>
    html
      .replace('lang="en"', `lang="${language}"`)
      .replace(/clock-top clock-white">[^<]*/, `clock-top clock-${opposite}">${end.clocks[opposite]}`)
      .replace(/clock-bottom clock-black">[^<]*/, `clock-bottom clock-${game.side}">${end.clocks[game.side]}`)
      .replace('<div data-tab="game">', `${writeChesscomMoves(end)}<div data-tab="game">`)
      .replace("</body>", `${modal ? writeChesscomModal(end) : ""}</body>`),
  );
  page
    .querySelector(".player-bottom .cc-user-block-component")
    .insertAdjacentHTML("beforeend", `<span class="rating-score-rating">${game.ratings.you}</span>`);
  signIn(page);
  return page;
}

const read = (page) => readFinishedChesscomGame(page, LOCATION);

test("knows when a game is being played, and when it's over", () => {
  const playing = loadPage("chesscom-game.html");
  const finished = loadFinishedPage(finishedGame("heldUntil"));

  expect([isPlayingOnChesscom(playing), isChesscomGameOver(playing)]).toEqual([true, false]);
  expect(isChesscomGameOver(finished)).toBe(true);
});

test("reads the moves, with pieces drawn as figurines, and the times", () => {
  const game = finishedGame("theyMissedPiece");

  const finished = read(loadFinishedPage(game));

  expect(finished).toMatchObject({ site: "chesscom", id: "123456789", side: game.side, result: game.result });
  expect(finished.moves).toEqual(game.moves.split(" "));
  expect(finished.spent).toHaveLength(finished.moves.length);
  expect(finished.finalClocks.every(Number.isFinite)).toBe(true);
  expect(finished.players).toEqual({
    you: { name: "MyUser", rating: game.ratings.you },
    opponent: { name: "OpponentName", rating: null },
  });
});

test("reads the same from a page in another language", () => {
  const game = finishedGame("closeLoss");

  expect(read(loadFinishedPage(game, { language: "ru" }))).toEqual(read(loadFinishedPage(game)));
});

test.each([
  ["timeout", "time"],
  ["checkmate", "checkmate"],
  ["resignation", "resignation"],
  ["move-rule", "other"],
])("understands a game that ended by %s", (reason, ending) => {
  const page = loadFinishedPage(finishedGame("heldUntil"), { change: (end) => ({ ...end, reason }) });

  expect(read(page).ending).toEqual(ending);
});

test.each([
  ["0:00.0", "time"],
  ["1:12", "resignation"],
])("works out the ending without Chess.com's window, when the loser had %s", (clock, ending) => {
  const game = finishedGame("heldUntil");
  const page = loadFinishedPage(game, {
    modal: false,
    change: (end) => ({
      ...end,
      clocks: { ...end.clocks, [game.side]: clock },
      moves: end.moves.map((move) => ({ ...move, san: move.san.replace("#", "") })),
    }),
  });

  expect(read(page).ending).toEqual(ending);
});

test("ignores moves from a variation", () => {
  const game = finishedGame("heldUntil");
  const page = loadFinishedPage(game);
  page
    .querySelector("[data-node='0-4']")
    .insertAdjacentHTML("afterend", '<div data-node="0-5-1-0"><span class="node-highlight-content">a3 </span></div>');

  expect(read(page).moves).toEqual(game.moves.split(" "));
});

describe("in Focus mode, which hides the moves", () => {
  function openInFocusMode(game, options) {
    const page = loadFinishedPage(game, options);
    const listed = read(page);
    document.body.innerHTML = page.body.innerHTML;
    signIn(document);
    enterFocusMode(document);
    return listed;
  }

  const rewindClocks = () =>
    document.querySelectorAll(".clock-component").forEach((clock) => (clock.textContent = "10:00"));

  const toTenths = (seconds) => seconds.map((time) => Math.round(time * 10) / 10);

  afterEach(() => {
    delete document.documentElement.dataset.caUsername;
    document.body.replaceChildren();
  });

  test.each(["heldUntil", "theyMissedPiece", "closeLoss"])("reads the same from the board (%s)", (kind) => {
    const game = finishedGame(kind);
    const listed = openInFocusMode(game);
    expect(isChesscomGameOver(document)).toBe(false);

    finishOnBoard(document, game);

    const finished = read(document);
    expect(isChesscomGameOver(document)).toBe(true);
    expect({ ...finished, spent: null }).toEqual({ ...listed, spent: null });
    expect(finished.spent).toHaveLength(listed.spent.length);
    finished.spent.forEach((time, ply) => expect(Math.abs(time - listed.spent[ply])).toBeLessThan(0.11));
  });

  test("uses the board's clocks when Chess.com has gone back to the start of the game", () => {
    const game = finishedGame("heldUntil");
    openInFocusMode(game);
    finishOnBoard(document, game);

    rewindClocks();

    const lastClocks = [0, 1].map((side) => game.clocks.findLast((_, ply) => ply % 2 === side));
    expect(toTenths(read(document).finalClocks)).toEqual(toTenths(lastClocks));
  });

  test("doesn't say how the game ended when only a clock could have told, and it was set back", () => {
    const game = finishedGame("heldUntil");
    const withoutMate = { ...game, moves: game.moves.replaceAll("#", "") };
    openInFocusMode(withoutMate, { modal: false });
    finishOnBoard(document, withoutMate);

    rewindClocks();

    expect(read(document)).toMatchObject({ result: game.result, ending: "other" });
  });
});

describe("whose game it was", () => {
  const finishedPage = () => loadFinishedPage(finishedGame("heldUntil"));

  test("is yours when either player has your name, in any case", () => {
    const page = finishedPage();
    const game = read(page);
    signIn(page, "myuser");

    expect(read(page)).toEqual(game);
  });

  test("reads the same when the board is turned", () => {
    const page = finishedPage();
    const game = read(page);

    turnChesscomBoard(page);

    expect(game.players.you.name).toEqual("MyUser");
    expect(read(page)).toEqual(game);
  });

  test("is yours in Theatre mode, which shows the names in other elements", () => {
    const page = finishedPage();
    const game = read(page);

    enterTheatreMode(page);

    expect(read(page)).toEqual(game);
  });

  test("isn't yours when neither player has your name", () => {
    const page = finishedPage();
    signIn(page, "Stranger");

    expect(read(page)).toBeNull();
  });

  test("isn't yours when you're signed out", () => {
    const page = finishedPage();
    delete page.documentElement.dataset.caUsername;

    expect(read(page)).toBeNull();
  });

  test("isn't read at all without the game's number", () => {
    expect(readFinishedChesscomGame(finishedPage(), { pathname: "/play/online" })).toBeNull();
  });

  test("isn't read when it can't tell which side was yours", () => {
    const page = finishedPage();
    page.querySelector(".clock-bottom").classList.remove("clock-white", "clock-black");

    expect(read(page)).toBeNull();
  });
});
