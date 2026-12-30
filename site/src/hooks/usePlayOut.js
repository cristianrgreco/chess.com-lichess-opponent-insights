import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { isYourPiece, markMove, playableMoves } from "@/game/puzzle.js";

const THEIR_NODES = 4_000;
const HINT_NODES = 40_000;
const THEIR_MOVE_MS = 500;
const BIG_MISTAKE = 20;
const WINNING = 70;
const WON = 95;
const WON_FOR = 10;
const HELD = 35;
const HELD_FOR = 15;

export const goalOf = ({ before }) => (before >= WINNING ? "win" : "hold");

function startOf({ game, ply, before }, played) {
  const start = {
    fen: game.positions[ply],
    ply,
    last: game.moves[ply - 1]?.uci ?? null,
    chance: before,
    line: [before],
    moves: 0,
    wonFor: 0,
    takenBack: 0,
    picked: null,
    slip: null,
    hint: null,
    isKept: false,
    previous: null,
  };
  const move = played && playableMoves(start.fen, played.slice(0, 2)).find(({ uci }) => uci === played);
  return move ? play(start, move) : start;
}

const play = (state, move) => ({
  ...state,
  fen: move.fen,
  ply: state.ply + 1,
  last: move.uci,
  tried: move.san,
  picked: null,
  hint: null,
  isKept: false,
  moves: state.moves + 1,
  previous: state,
});

function reply(state, uci) {
  const chess = new Chess(state.fen);
  const move = chess.move(toMove(uci));
  return { ...state, fen: chess.fen(), ply: state.ply + 1, last: toUci(move), slip: null };
}

function weigh(state, evaluation) {
  const chance = 100 - winningChance(evaluation);
  const { previous } = state;
  const weighed = {
    ...state,
    chance,
    line: [...state.line, chance],
    wonFor: chance >= WON ? state.wonFor + 1 : 0,
  };
  const [answer] = evaluation.pv;
  if (previous.chance - chance < BIG_MISTAKE) return reply(weighed, answer);
  return { ...weighed, slip: { before: previous.chance, after: chance, answer } };
}

function endOf({ fen, ply, wonFor, moves, chance, line }, side, goal) {
  const chess = new Chess(fen);
  const isYourTurn = (ply % 2 === 0) === (side === "white");
  if (chess.isCheckmate()) return isYourTurn ? "lost" : "won";
  if (chess.isGameOver()) return goal === "win" ? "drawn" : "held";
  if (!isYourTurn) return null;
  if (wonFor >= WON_FOR) return "resigned";
  return goal === "hold" && moves >= HELD_FOR && chance >= HELD && line.length > HELD_FOR ? "held" : null;
}

export function usePlayOut({ position, played = null, engine, onStart = () => {} }) {
  const { game } = position;
  const [state, setState] = useState(() => startOf(position, played));
  const { fen, ply, slip, picked, hint, last, previous } = state;
  const end = endOf(state, game.side, goalOf(position));
  const isYours = (ply % 2 === 0) === (game.side === "white");
  const isThinking = !isYours && !end && !slip;

  useEffect(() => {
    if (!isThinking) return undefined;
    let isWanted = true;
    const pause = new Promise((resolve) => setTimeout(resolve, THEIR_MOVE_MS));
    Promise.all([engine.evaluate(fen, THEIR_NODES), pause])
      .then(([evaluation]) => isWanted && setState((current) => weigh(current, evaluation)))
      .catch((err) => isWanted && console.error("The computer couldn't move", err));
    return () => {
      isWanted = false;
    };
  }, [isThinking, fen, engine]);

  const canMove = isYours && !end;

  function pick(square) {
    const move = picked && playableMoves(fen, picked).find(({ to }) => to === square);
    if (!move) return setState({ ...state, picked: isYourPiece(fen, square) && square !== picked ? square : null });
    if (state.moves === 0) onStart();
    return setState(play(state, move));
  }

  const takenBack = () => ({ ...previous, picked: null, takenBack: state.takenBack + 1 });

  async function showBetter() {
    const before = takenBack();
    setState(before);
    const { pv } = await engine.evaluate(before.fen, HINT_NODES);
    const move = playableMoves(before.fen, pv[0].slice(0, 2)).find(({ uci }) => uci === pv[0]);
    setState((current) => (current === before ? { ...current, hint: move } : current));
  }

  return {
    ...state,
    end,
    isThinking,
    board: {
      fen,
      marks: { ...(last && markMove(last, slip ? "bad" : "on")), ...(picked && { [picked]: "on" }) },
      targets: picked ? playableMoves(fen, picked).map(({ to }) => to) : [],
      arrows: hint ? [{ uci: hint.uci, tone: "good" }] : [],
      verdict: slip ? { square: last.slice(2, 4), isGood: false } : null,
      onPick: canMove ? pick : null,
      canDrag: (square) => canMove && isYourPiece(fen, square),
    },
    takeBack: () => setState(takenBack()),
    playOn: () => setState(reply(state, slip.answer)),
    startAgain: () => setState(startOf(position, null)),
    showBetter,
  };
}
