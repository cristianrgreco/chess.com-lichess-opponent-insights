import { decodeGame, encodeGame } from "../src/handoff.js";
import { fromChesscom } from "../src/parsers/chesscom.js";
import { fromLichess } from "../src/parsers/lichess.js";

const CHESSCOM_GAME = {
  url: "https://www.chess.com/game/live/123456789",
  rules: "chess",
  rated: true,
  time_class: "blitz",
  time_control: "180+2",
  end_time: 1_797_000_000,
  white: { username: "Opponent", rating: 1300, result: "win" },
  black: { username: "Player", rating: 1250, result: "checkmated" },
  pgn: '[Event "Live Chess"]\n[Site "Chess.com"]\n\n1. e4 {[%clk 0:03:00.9]} 1... f6 {[%clk 0:02:58]} 2. d4 {[%clk 0:03:01]} 2... g5 {[%clk 0:02:55.5]} 3. Qh5# {[%clk 0:03:00]} 1-0\n',
};
const LICHESS_GAME = {
  id: "abcd1234",
  rated: true,
  variant: "standard",
  speed: "blitz",
  status: "mate",
  winner: "white",
  lastMoveAt: 1_797_000_000_000,
  players: { white: { user: { name: "Player" }, rating: 1500 }, black: { user: { name: "Opponent" }, rating: 1510 } },
  moves: "e4 f6 d4 g5 Qh5#",
  clocks: [18003, 17800, 18100, 17500, 17900, 17500],
  clock: { initial: 180, increment: 2 },
};

test("reads a Chess.com game from the loser's side", () => {
  const game = fromChesscom(CHESSCOM_GAME, "player");

  expect(game).toMatchObject({
    site: "chesscom",
    id: "123456789",
    side: "black",
    result: "lost",
    ending: "checkmate",
    playedAt: 1_797_000_000_000,
    players: { you: { name: "Player", rating: 1250 }, opponent: { name: "Opponent", rating: 1300 } },
    timeControl: { initial: 180, increment: 2 },
  });
  expect(game.moves.map(({ san }) => san)).toEqual(["e4", "f6", "d4", "g5", "Qh5#"]);
  expect(game.moves.map(({ clock }) => clock)).toEqual([180.9, 178, 181, 175.5, 180]);
});

test("leaves out Chess.com variants", () => {
  expect(fromChesscom({ ...CHESSCOM_GAME, rules: "chess960" }, "player")).toBeNull();
});

test("leaves out Chess.com games that start from a position of their own, as in some arenas", () => {
  const from = (setup) => fromChesscom({ ...CHESSCOM_GAME, initial_setup: setup }, "player");

  expect(from("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1").moves).toHaveLength(5);
  expect(from("r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 4 4")).toBeNull();
});

test.each([
  ["win", "timeout", "won", "time"],
  ["resigned", "win", "lost", "resignation"],
  ["agreed", "agreed", "drew", "agreement"],
  ["insufficient", "insufficient", "drew", "insufficient"],
  ["50move", "50move", "drew", "fiftyMoves"],
  ["timevsinsufficient", "timevsinsufficient", "drew", "time"],
])("reads the Chess.com result %s against %s", (black, white, result, ending) => {
  const game = fromChesscom(
    {
      ...CHESSCOM_GAME,
      white: { ...CHESSCOM_GAME.white, result: white },
      black: { ...CHESSCOM_GAME.black, result: black },
    },
    "player",
  );

  expect(game).toMatchObject({ result, ending });
});

test("reads a Lichess game, with the clock that was running at the end", () => {
  const game = fromLichess(LICHESS_GAME, { username: "player" });

  expect(game).toMatchObject({ site: "lichess", id: "abcd1234", side: "white", result: "won", ending: "checkmate" });
  expect(game.moves.map(({ clock }) => clock)).toEqual([180.03, 178, 181, 175, 179]);
  expect(game.finalClock).toEqual(175);
  expect(
    fromLichess({ ...LICHESS_GAME, clocks: LICHESS_GAME.clocks.slice(0, 5) }, { username: "player" }).finalClock,
  ).toBeNull();
});

test.each([
  ["arena", 90],
  ["swiss", 180],
])("takes a halved first clock for berserk only where Lichess allows it: %s", (source, initial) => {
  const clocks = [9003, 18003, 8800, 17800, 8600, 17500];
  const game = fromLichess({ ...LICHESS_GAME, source, clocks }, { username: "player" });

  expect(game.initial).toEqual(initial);
  expect(decodeGame({ site: "lichess", id: game.id, hash: encodeGame(game) }).initial).toEqual(initial);
});

const KNIGHT_TOURS = ["g1 f3 d4 b3 a5 c4 e5 g6 f4 h3", "g8 f6 d5 e3 f5 h6"].map((squares) => squares.split(" "));
const FIFTY_MOVES_OF_KNIGHTS = Array.from({ length: 100 }, (_, ply) => {
  const tour = KNIGHT_TOURS[ply % 2];
  const step = Math.floor(ply / 2);
  return tour[step % tour.length] + tour[(step + 1) % tour.length];
}).join(" ");
const DOWN_TO_A_KNIGHT = [
  "h3 h6 e3 f6 a4 d5 Bb5+ Kf7 Bc4 Bxh3 gxh3 dxc4 h4 Qxd2+ Nxd2 b5 axb5 Rh7 Nxc4 c6 bxc6 Nxc6 Rxa7 Rxa7",
  "b3 Ne5 Nxe5+ fxe5 c4 Rh8 Kf1 Ra4 bxa4 e6 Qe1 g6 Bd2 Be7 e4 Bxh4 Bxh6 Rxh6 Rxh4 Rxh4 Ke2 Rxe4+ Kf1 Rxc4",
  "Qxe5 Rxa4 Qxe6+ Kxe6 f4 Rxf4+ Kg2 Ke7 Nh3 Kd7 Nxf4 Nf6 Nxg6 Ke8 Kg3 Ne4+ Kh3 Ng5+ Kh4 Nf7 Nh8 Nxh8",
].join(" ");

test.each([
  ["fiftyMoves", FIFTY_MOVES_OF_KNIGHTS],
  ["insufficient", DOWN_TO_A_KNIGHT],
  ["repetition", "Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8"],
  ["stalemate", "e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6"],
  ["agreement", "e4 e5 Nf3 Nc6"],
])("sees on the board how a Lichess game was drawn, which Lichess doesn't say: %s", (ending, moves) => {
  const drawn = { ...LICHESS_GAME, status: "draw", winner: undefined, moves };

  expect(fromLichess(drawn, { username: "player" })).toMatchObject({ result: "drew", ending });
});

test("keeps how a game was lost, even when the position had come up three times", () => {
  const lost = { ...LICHESS_GAME, status: "outoftime", winner: "black", moves: "Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8" };

  expect(fromLichess(lost, { username: "player" })).toMatchObject({ result: "lost", ending: "time" });
});

test("reads an increment of a part of a second, and carries it in a link", () => {
  const game = fromChesscom({ ...CHESSCOM_GAME, time_control: "60+0.1" }, "player");

  expect(game.timeControl).toEqual({ initial: 60, increment: 0.1 });
  expect(decodeGame({ site: "chesscom", id: game.id, hash: encodeGame(game) }).timeControl).toEqual(game.timeControl);
});

test("can be told which side was yours", () => {
  expect(fromLichess(LICHESS_GAME, { side: "black" })).toMatchObject({ side: "black", result: "lost" });
});

test.each([["started"], ["aborted"], ["noStart"]])("leaves out a Lichess game that's %s", (status) => {
  expect(fromLichess({ ...LICHESS_GAME, status }, { username: "player" })).toBeNull();
});

test("leaves out an aborted Chess.com game, which nobody lost", () => {
  const [white, black] = [CHESSCOM_GAME.white, CHESSCOM_GAME.black].map((player) => ({ ...player, result: "aborted" }));

  expect(fromChesscom({ ...CHESSCOM_GAME, white, black }, "player")).toBeNull();
});

const IMPORTED_GAME = {
  id: "abcd1234",
  rated: false,
  variant: "standard",
  speed: "correspondence",
  source: "import",
  status: "unknownFinish",
  winner: "white",
  players: { white: { name: "Somebody" }, black: { name: "Stockfish" } },
  moves: "e4 f6 d4",
};

test("reads an imported game that Lichess doesn't know the ending of", () => {
  expect(fromLichess(IMPORTED_GAME, { side: "white" })).toMatchObject({
    result: "won",
    ending: "unknown",
    timeControl: null,
    players: { you: { name: "Somebody" }, opponent: { name: "Stockfish" } },
  });
});

test("sees the checkmate on the board when Lichess doesn't know the ending", () => {
  const mated = { ...IMPORTED_GAME, moves: "e4 f6 d4 g5 Qh5" };

  expect(fromLichess(mated, { side: "black" })).toMatchObject({ result: "lost", ending: "checkmate" });
});

test("leaves out an imported game that nobody has won yet", () => {
  expect(fromLichess({ ...IMPORTED_GAME, winner: undefined }, { side: "white" })).toBeNull();
});

test.each([
  ["a variant", { variant: "chess960" }],
  ["a custom position", { initialFen: "8/8/8/8/8/8/8/K6k w - - 0 1" }],
  ["moves that don't replay", { moves: "e4 e5 Qh8#" }],
])("leaves out a Lichess game with %s", (_, change) => {
  expect(fromLichess({ ...LICHESS_GAME, ...change }, { username: "player" })).toBeNull();
});

test("reads a Chess.com game quickly, whatever is in its comments", () => {
  const pgn = `${CHESSCOM_GAME.pgn.trim().replace(" 1-0", "")} {${"{".repeat(50_000)} 1-0`;
  const started = performance.now();

  fromChesscom({ ...CHESSCOM_GAME, pgn }, "player");

  expect(performance.now() - started).toBeLessThan(500);
});

test("never says that somebody who left the game resigned", () => {
  const left = { ...CHESSCOM_GAME, black: { ...CHESSCOM_GAME.black, result: "abandoned" } };

  expect(fromChesscom(left, "player")).toMatchObject({ result: "lost", ending: "other" });
  expect(fromLichess({ ...LICHESS_GAME, status: "timeout" }, { username: "opponent" })).toMatchObject({
    result: "lost",
    ending: "other",
  });
});
