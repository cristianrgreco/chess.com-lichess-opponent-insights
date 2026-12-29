import fs from "node:fs";
import path from "node:path";
import { Chess } from "chess.js";

const FILE = path.join(import.meta.dirname, "e2e", "data", "finished-games.json");
const LICHESS_STATUS = { checkmate: "mate", resignation: "resign", time: "outoftime", stalemate: "stalemate" };
const CHESSCOM_REASONS = {
  time: "timeout",
  checkmate: "checkmate",
  resignation: "resignation",
  agreement: "agreement",
};
const opposite = (side) => (side === "white" ? "black" : "white");

const GAMES = JSON.parse(fs.readFileSync(FILE, "utf8"));
export const FINISHED_GAMES = GAMES.filter(({ needsTheEngine }) => !needsTheEngine);
export const finishedGame = (kind) => GAMES.find((game) => game.kind === kind);

const winnerOf = ({ side, result }) => ({ won: side, lost: opposite(side) })[result];

export function toLichessExport({ moves, clocks, ratings, timeControl, ...game }) {
  const player = (name, rating) => ({ user: { name, id: name.toLowerCase() }, rating });
  const [you, opponent] = [player("MyUser", ratings.you), player("OpponentName", ratings.opponent)];
  return {
    id: "abcd1234",
    variant: "standard",
    speed: "blitz",
    rated: true,
    status: LICHESS_STATUS[game.ending] ?? "draw",
    winner: winnerOf(game),
    players: game.side === "white" ? { white: you, black: opponent } : { white: opponent, black: you },
    clock: timeControl,
    moves,
    clocks: clocks.map((clock) => Math.round(clock * 100)),
  };
}

const formatClock = (seconds) =>
  seconds < 20
    ? `0:${seconds.toFixed(1).padStart(4, "0")}`
    : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export function toChesscomLine(moves, clocks = []) {
  const chess = new Chess();
  return moves.split(" ").map((san, ply) => {
    const { from, to } = chess.move(san);
    const clock = clocks[ply];
    return { from, to, san, ...(clock !== undefined && { time: Math.round(clock * 10) }) };
  });
}

export function toChesscomBoard({ side, moves, clocks, ratings, timeControl, ...game }) {
  const you = { name: "MyUser", rating: ratings.you };
  const opponent = { name: "OpponentName", rating: ratings.opponent };
  const [white, black] = side === "white" ? [you, opponent] : [opponent, you];
  return {
    white: white.name,
    black: black.name,
    headers: { WhiteElo: `${white.rating}`, BlackElo: `${black.rating}` },
    timeControl: { baseTime: timeControl.initial * 1000, increment: timeControl.increment * 1000 },
    result: { white: "1-0", black: "0-1" }[winnerOf({ side, ...game })] ?? "1/2-1/2",
    line: toChesscomLine(moves, clocks),
    isFlipped: side === "black",
  };
}

export function readChesscomClocks({ clocks }) {
  const lastClock = (offset) => formatClock(clocks.findLast((_, ply) => ply % 2 === offset));
  return { white: lastClock(0), black: lastClock(1) };
}

export const writeChesscomModal = ({ ending }) => `
  <div class="game-over-modal-shell-container"><div class="game-over-modal-shell-content">
    <div class="game-over-modal-header-component"><div class="game-over-modal-header-header">
      <div class="game-over-modal-title-component"><span>Game over</span></div>
      <div class="game-over-modal-subtitle-component"><div class="game-over-modal-subtitle-first-line">
        <a class="game-over-modal-subtitle-text" href="https://www.chess.com/article/view/how-chess-games-can-end-8-ways-explained#${CHESSCOM_REASONS[ending] ?? "repetition"}" target="_blank">reason</a>
      </div></div>
    </div></div>
  </div></div>`;
