import { isChesscomGameOver, isPlayingOnChesscom, readFinishedChesscomGame } from "@/chesscom/finished-game.js";
import { finishedGame, readChesscomEnd, writeChesscomModal, writeChesscomMoves } from "../../finished-games.js";
import { loadPage } from "../page-fixtures.js";

const LOCATION = { pathname: "/game/live/123456789" };
const OPPOSITE_PLACES = { top: "bottom", bottom: "top" };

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
  return page;
}

const read = (page, wasPlaying = true) => readFinishedChesscomGame(page, LOCATION, { wasPlaying });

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

describe("whose game it was", () => {
  const won = finishedGame("missedMate").result === "won" ? "missedMate" : "whatWon";

  test("is yours when you could resign", () => {
    expect(read(loadFinishedPage(finishedGame("heldUntil")))).not.toBeNull();
  });

  test("is yours when Chess.com says that you won", () => {
    expect(read(loadFinishedPage(finishedGame(won)), false)).not.toBeNull();
  });

  test("isn't yours when Chess.com names the colour that won", () => {
    const page = loadFinishedPage(finishedGame(won), {
      change: (end) => ({ ...end, headerClass: "game-over-modal-header-whiteWon" }),
    });

    expect(read(page, false)).toBeNull();
  });

  test("isn't known when you only watched it being lost", () => {
    expect(read(loadFinishedPage(finishedGame("heldUntil")), false)).toBeNull();
  });

  test("is yours after a reload when the name is yours, in any case", () => {
    const page = loadFinishedPage(finishedGame("heldUntil"));

    expect(readFinishedChesscomGame(page, LOCATION, { wasPlaying: false, username: "myuser" })).not.toBeNull();
    expect(readFinishedChesscomGame(page, LOCATION, { wasPlaying: false, username: "Stranger" })).toBeNull();
  });

  test.each([true, false])("reads your side of the board when it's turned round (playing: %s)", (wasPlaying) => {
    const readAsMyUser = (page) => readFinishedChesscomGame(page, LOCATION, { wasPlaying, username: "MyUser" });
    const page = loadFinishedPage(finishedGame("heldUntil"));
    const expected = readAsMyUser(page);

    for (const element of page.querySelectorAll(".player-component, .clock-component")) {
      element.className = element.className.replace(/(?<=-)(?:top|bottom)/, (place) => OPPOSITE_PLACES[place]);
    }

    expect(expected.players.you.name).toEqual("MyUser");
    expect(readAsMyUser(page)).toEqual(expected);
  });

  test("isn't read at all without the game's number", () => {
    expect(
      readFinishedChesscomGame(loadFinishedPage(finishedGame(won)), { pathname: "/play/online" }, { wasPlaying: true }),
    ).toBeNull();
  });

  test("isn't read when it can't tell which side was yours", () => {
    const page = loadFinishedPage(finishedGame(won));
    page.querySelector(".clock-bottom").classList.remove("clock-white", "clock-black");

    expect(read(page)).toBeNull();
  });

  test("isn't yours when you're signed out", () => {
    const page = loadFinishedPage(finishedGame(won));
    page.documentElement.classList.add("user-logged-out");

    expect(read(page)).toBeNull();
  });
});
