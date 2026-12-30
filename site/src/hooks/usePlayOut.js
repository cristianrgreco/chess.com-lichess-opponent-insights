import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { toMove, toUci } from "@insights/board.js";
import { winningChance } from "@insights/chances.js";
import { CANDIDATES, chooseMove, luckOf, OPPONENT_NODES } from "@/library/opponent.js";
import { engineProblemOf } from "@/engine/download.js";
import { chanceWhenOver, countDecided, endOf, isGoodEnd } from "@/library/play-out.js";
import { isYourPiece, markMove, playableMoves } from "@/game/puzzle.js";
import { partAt } from "@/library/parts.js";
import { reportError } from "@/usage/usage.js";

const CHANCE_NODES = 20_000;
const HINT_NODES = 40_000;
const THEIR_MOVE_MS = 500;
const BIG_MISTAKE = 20;

const startOf = ({ key, game, ply, before }, attempt = 0) => ({
  key,
  attempt,
  fen: game.positions[ply],
  ply,
  last: game.moves[ply - 1]?.uci ?? null,
  answered: null,
  chance: before,
  line: [before],
  moves: 0,
  wonFor: 0,
  lostFor: 0,
  takenBack: 0,
  picked: null,
  slip: null,
  hint: null,
  problem: null,
  previous: null,
});

const scoreOf = (state, chance) => ({ chance, line: [...state.line, chance] });

function finalScoreOf(state, fen) {
  const theirs = chanceWhenOver(new Chess(fen));
  return theirs === null ? {} : scoreOf(state, 100 - theirs);
}

const play = (state, move) => ({
  ...state,
  ...finalScoreOf(state, move.fen),
  fen: move.fen,
  ply: state.ply + 1,
  last: move.uci,
  tried: move.san,
  answered: null,
  picked: null,
  hint: null,
  moves: state.moves + 1,
  previous: state,
});

function answerWith(fen, uci) {
  const chess = new Chess(fen);
  const move = chess.move(toMove(uci));
  return { uci: toUci(move), san: move.san, fen: chess.fen(), chance: chanceWhenOver(chess) };
}

const reply = (state, { uci, san, fen, chance }) => ({
  ...state,
  answered: san,
  fen,
  ply: state.ply + 1,
  last: uci,
  slip: null,
  ...scoreOf(state, chance),
  ...countDecided(state, chance),
});

export function weigh(state, chance, answer) {
  const { previous } = state;
  if (previous.chance - chance < BIG_MISTAKE) return reply(state, answer);
  return { ...state, chance, slip: { before: previous.chance, after: chance, answer } };
}

export function usePlayOut({ position, rating, engine, canStart, isPlaying, onStart }) {
  const { game, key, goal } = position;
  const { site } = game;
  const [state, setState] = useState(() => startOf(position));
  if (state.key !== key || (!isPlaying && state.moves > 0)) setState(startOf(position));
  const { fen, ply, slip, picked, hint, last, previous, attempt, problem } = state;
  const end = endOf(state, game.side, goal);
  const isYours = (ply % 2 === 0) === (game.side === "white");
  const isThinking = !isYours && !end && !slip && !problem;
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
      const chosen = chooseMove(candidates, { part, site, rating, luck: luckOf(key, attempt, ply) });
      const answer = answerWith(fen, chosen.pv[0]);
      const chance = answer.chance ?? winningChance(await engine.evaluate(answer.fen, CHANCE_NODES));
      if (isWanted) setState((current) => weigh(current, 100 - winningChance(evaluation), { ...answer, chance }));
    }
    think().catch((err) => {
      if (!isWanted) return;
      console.error("The computer couldn't move", err);
      reportError(err);
      setState((current) => ({ ...current, problem: engineProblemOf(err) }));
    });
    return () => {
      isWanted = false;
    };
  }, [isThinking, fen, engine, part, site, rating, key, attempt, ply]);

  const canMove = canStart && isYours && !end;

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
    const change = (next) => setState((current) => (current === before ? { ...current, ...next } : current));
    try {
      const { pv } = await engine.evaluate(before.fen, HINT_NODES);
      const chess = new Chess(before.fen);
      const { san } = chess.move(toMove(pv[0]));
      change({ hint: { uci: pv[0], san } });
    } catch (err) {
      console.error("Couldn't find a better move", err);
      reportError(err);
      change({ problem: engineProblemOf(err) });
    }
  }

  return {
    ...state,
    end,
    isGood: isGoodEnd(end),
    board: {
      fen,
      marks: { ...(last && markMove(last, slip ? "bad" : "on")), ...(picked && { [picked]: "on" }) },
      targets: picked ? playableMoves(fen, picked).map(({ to }) => to) : [],
      arrows: hint ? [{ uci: hint.uci, tone: "good" }] : [],
      verdict: slip ? { square: last.slice(2, 4), isGood: false } : null,
      onPick: canMove ? pick : isThinking && canStart ? () => {} : null,
      canDrag: (square) => canMove && isYourPiece(fen, square),
    },
    takeBack: () => setState(takenBack()),
    playOn: () => setState(reply(state, slip.answer)),
    startAgain: () => setState(startOf(position, attempt + 1)),
    tryAgain: () => setState({ ...state, problem: null }),
    showBetter,
  };
}
