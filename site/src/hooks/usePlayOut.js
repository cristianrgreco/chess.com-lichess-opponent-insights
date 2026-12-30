import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { CANDIDATES, chooseMove, luckOf, OPPONENT_NODES } from "@/library/opponent.js";
import { chanceWhenOver, countDecided, endOf, goalOf } from "@/library/play-out.js";
import { isYourPiece, markMove, playableMoves } from "@/game/puzzle.js";
import { partAt } from "@/library/parts.js";

const CHANCE_NODES = 20_000;
const HINT_NODES = 40_000;
const THEIR_MOVE_MS = 500;
const BIG_MISTAKE = 20;

function startOf({ game, ply, before }, { played = null, attempt = 0 } = {}) {
  const start = {
    attempt,
    fen: game.positions[ply],
    ply,
    last: game.moves[ply - 1]?.uci ?? null,
    chance: before,
    line: [before],
    moves: 0,
    wonFor: 0,
    lostFor: 0,
    takenBack: 0,
    picked: null,
    slip: null,
    hint: null,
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
  moves: state.moves + 1,
  previous: state,
});

function answerWith(fen, uci) {
  const chess = new Chess(fen);
  const move = chess.move(toMove(uci));
  return { uci: toUci(move), fen: chess.fen(), chance: chanceWhenOver(chess) };
}

const reply = (state, { uci, fen, chance }) => ({
  ...state,
  fen,
  ply: state.ply + 1,
  last: uci,
  slip: null,
  chance,
  line: [...state.line, chance],
  ...countDecided(state, chance),
});

export function weigh(state, chance, answer) {
  const { previous } = state;
  if (previous.chance - chance < BIG_MISTAKE) return reply(state, answer);
  return { ...state, chance, slip: { before: previous.chance, after: chance, answer } };
}

export function usePlayOut({ position, played = null, rating, engine, isPlaying, onStart }) {
  const { game, key } = position;
  const goal = goalOf(position);
  const [state, setState] = useState(() => startOf(position, { played }));
  if (!isPlaying && state.moves > 0) setState(startOf(position));
  const { fen, ply, slip, picked, hint, last, previous, attempt } = state;
  const end = endOf(state, game.side, goal);
  const isYours = (ply % 2 === 0) === (game.side === "white");
  const isThinking = !isYours && !end && !slip;
  const part = partAt(game, Math.min(position.ply, game.positions.length - 1));

  useEffect(() => {
    if (!isThinking) return undefined;
    let isWanted = true;
    async function think() {
      const [candidates, evaluation] = await Promise.all([
        engine.rank(fen, OPPONENT_NODES, CANDIDATES),
        engine.evaluate(fen, CHANCE_NODES),
        new Promise((resolve) => setTimeout(resolve, THEIR_MOVE_MS)),
      ]);
      const chosen = chooseMove(candidates, { part, rating, luck: luckOf(key, attempt, ply) });
      const answer = answerWith(fen, chosen.pv[0]);
      const chance = answer.chance ?? winningChance(await engine.evaluate(answer.fen, CHANCE_NODES));
      if (isWanted) setState((current) => weigh(current, 100 - winningChance(evaluation), { ...answer, chance }));
    }
    think().catch((err) => isWanted && console.error("The computer couldn't move", err));
    return () => {
      isWanted = false;
    };
  }, [isThinking, fen, engine, part, rating, key, attempt, ply]);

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
    goal,
    end,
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
    startAgain: () => setState(startOf(position, { attempt: attempt + 1 })),
    showBetter,
  };
}
