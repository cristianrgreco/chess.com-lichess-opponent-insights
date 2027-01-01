import { readFileSync } from "node:fs";
import path from "node:path";
import { createGame } from "../../src/game.js";

const FIXTURES = path.resolve(import.meta.dirname, "..", "fixtures");
export const ENGINE_ANSWERS = path.join(FIXTURES, "engine-answers.json");
export const PEOPLES_GUESSES = path.join(FIXTURES, "peoples-guesses.json");

export const readGames = () => JSON.parse(readFileSync(path.join(FIXTURES, "games.json"), "utf8"));
export const readAnswers = () => JSON.parse(readFileSync(ENGINE_ANSWERS, "utf8"));
export const readGuesses = () => JSON.parse(readFileSync(PEOPLES_GUESSES, "utf8"));

export function toGame({ moves, ratings, ...game }) {
  return createGame({
    ...game,
    moves: moves.split(" "),
    players: { you: { name: "You", rating: ratings.you }, opponent: { name: "Opponent", rating: ratings.opponent } },
  });
}
