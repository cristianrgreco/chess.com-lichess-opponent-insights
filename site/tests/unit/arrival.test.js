import { analyseGame } from "@insights/analysis.js";
import { packAnswers } from "@insights/answers.js";
import { encodeGame } from "@insights/handoff.js";
import { createRememberingEngine } from "@/engine/remembering-engine.js";
import { readArrival } from "@/game/arrival.js";
import { recordedEngine, recordedGame } from "../../../insights/tests/support/recorded-analysis.js";

const GAME = recordedGame("chesscom-031");
const engine = createRememberingEngine(recordedEngine(GAME));
await analyseGame(GAME, engine, { onlyTheStory: true });
const ANSWERS = `&answers=${packAnswers(GAME, engine.answers)}`;

test.each([
  ["Stockfish's answers", `&card=stockfish&from=card&move=26${ANSWERS}`, "answered"],
  ["Stockfish's answers about the whole game", `&card=stockfish${ANSWERS}`, "answered"],
  ["damaged answers", `&card=stockfish&from=card&move=26${ANSWERS.slice(0, -9)}`, "unanswered"],
  ["no answers, as from older extensions", "&card=stockfish&from=card&move=26", "unanswered"],
  ["no answers about the whole game", "&card=stockfish", "unanswered"],
  ["nothing but the card, as from the oldest extensions", "&from=card", "unanswered"],
  ["facts without Stockfish", "&card=rules&from=card&move=26&why=slow", "unread"],
  ["no card", "", null],
  ["an example", "&example", null],
])("knows a link with %s", (_, flags, cardKind) => {
  const { site, id } = GAME;
  expect(readArrival({ site, id, hash: `#${encodeGame(GAME)}${flags}` })).toMatchObject({ cardKind });
});
