import { otherSide } from "@insights/board.js";
import { readFinishedBoard } from "@/chesscom/board.js";
import { readPlayers } from "@/chesscom/players.js";

const PLAYER_CONTROLS = ".resign-button-component, .draw-button-component";
const MAIN_LINE = /^0-\d+$/;
const TENTHS = 10;
const CLOCK_ROUNDING_SECONDS = 1;
const ENDINGS = {
  agreement: "agreement",
  checkmate: "checkmate",
  repetition: "repetition",
  resignation: "resignation",
  stalemate: "stalemate",
  timeout: "time",
};

export const getChesscomGameId = (location) => location.pathname.match(/(\d+)\/?$/)?.[1] ?? null;
export const isPlayingOnChesscom = (document) => document.querySelector(PLAYER_CONTROLS) !== null;
export const isChesscomGameOver = (document) => findWinner(document) !== null;

const readListedResult = (document) => document.querySelector(".result-row .game-result")?.textContent.trim();

function findWinner(document) {
  const result = readListedResult(document) ?? readFinishedBoard(document)?.result;
  if (result === "1-0") return "white";
  if (result === "0-1") return "black";
  return /^(?:½|1\/2)/.test(result ?? "") ? "nobody" : null;
}

export function readFinishedChesscomGame(document, location) {
  const winner = findWinner(document);
  const players = readPlayers(document);
  const id = getChesscomGameId(location);
  if (!winner || !players?.isYourGame || id === null) return null;

  const { you, opponent } = players;
  const { side } = you;
  const { moves, spent, finalClocks, areRewound } = readListedResult(document)
    ? readFromList(document)
    : readFromBoard(document);
  const result = winner === "nobody" ? "drew" : winner === side ? "won" : "lost";
  return {
    site: "chesscom",
    id,
    side,
    result,
    ending: readEnding(document, { result, side, lastMove: moves.at(-1) ?? "", areRewound }),
    players: { you: withRating(you), opponent: withRating(opponent) },
    moves,
    spent,
    finalClocks,
  };
}

const readClocks = (document) => ["white", "black"].map((colour) => readClock(document, colour));

const readFromList = (document) => ({
  moves: readMoves(document),
  spent: readTimes(document),
  finalClocks: readClocks(document),
});

function readFromBoard(document) {
  const { moves, spent, lastClocks } = readFinishedBoard(document);
  const clocks = readClocks(document);
  const areRewound = clocks.some((clock, side) => clock > lastClocks[side] + CLOCK_ROUNDING_SECONDS);
  return { moves, spent, finalClocks: areRewound ? lastClocks : clocks, areRewound };
}

function readMoves(document) {
  return Array.from(document.querySelectorAll("[data-node]"))
    .filter((node) => MAIN_LINE.test(node.getAttribute("data-node")))
    .map((node) => {
      const text = node.querySelector(".node-highlight-content")?.textContent.trim() ?? "";
      const piece = node.querySelector("[data-figurine]")?.getAttribute("data-figurine") ?? "";
      return text.endsWith("=") ? text + piece : piece + text;
    });
}

const readTimes = (document) =>
  Array.from(
    document.querySelectorAll("[data-move-list-el='timestamp'][data-time]"),
    (time) => Number(time.getAttribute("data-time")) / TENTHS,
  );

function readClock(document, colour) {
  const parts = document.querySelector(`.clock-component.clock-${colour}`)?.textContent.match(/\d+(?:[:.]\d+)+/)?.[0];
  return parts ? parts.split(":").reduce((total, part) => total * 60 + Number(part), 0) : NaN;
}

function withRating({ element, name }) {
  const rating = element
    .querySelector(".rating-score-rating, [class*='cc-user-rating']")
    ?.textContent.match(/\d+/)?.[0];
  return { name, rating: rating ? Number(rating) : null };
}

function readEnding(document, { result, side, lastMove, areRewound }) {
  const reason = document.querySelector(".game-over-modal-subtitle-text")?.getAttribute("href")?.split("#")[1];
  if (reason) return ENDINGS[reason] ?? "other";
  if (result === "drew") return "other";
  if (lastMove.endsWith("#")) return "checkmate";
  if (areRewound) return "other";
  const loser = result === "won" ? otherSide(side) : side;
  return readClock(document, loser) === 0 ? "time" : "resignation";
}
