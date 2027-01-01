import { analyseGame } from "../../src/analysis.js";
import { SHORTEST_GAME } from "../../src/game.js";
import { levelToAsk } from "../../src/at-your-level.js";
import { readAnswers, readGames, readGuesses, toGame } from "./games.js";
import { createRecordedEngine, createRecordedPeople, positionCalled, unpack } from "./recorded-engine.js";

const GAMES = readGames()
  .filter(({ recorded }) => recorded)
  .map(toGame);
const ANSWERS = readAnswers();
const GUESSES = readGuesses();
const analyses = new Map();

export const recordedGames = () => GAMES;
export const readableGames = () => GAMES.filter(({ moves }) => moves.length >= SHORTEST_GAME);
export const recordedGame = (id) => GAMES.find((game) => game.id === id);
export const recordedEngine = (game) => createRecordedEngine(game, ANSWERS[game.id]);

export const recordedPeople = (game) =>
  levelToAsk(game) === null ? null : createRecordedPeople(game, GUESSES[game.id]);

async function analyse(id, options) {
  const game = recordedGame(id);
  const guessMoves = recordedPeople(game);
  return { game, analysis: await analyseGame(game, recordedEngine(game), { ...options, guessMoves }) };
}

export function analyseRecorded(id, options = {}) {
  const key = `${id} ${JSON.stringify(options)}`;
  if (!analyses.has(key)) analyses.set(key, analyse(id, options));
  return analyses.get(key);
}

export const recordedAnswers = () =>
  GAMES.flatMap((game) =>
    Object.entries(ANSWERS[game.id]).flatMap(([nodes, positions]) =>
      Object.entries(positions).map(([name, answer]) => ({
        nodes,
        fen: positionCalled(game, name),
        ...unpack(answer),
      })),
    ),
  );
