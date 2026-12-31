import { analyseGame, NODES } from "../src/analysis.js";
import { packAnswers, unpackAnswers } from "../src/answers.js";
import { passTurn } from "../src/board.js";
import { winningChance } from "../src/chances.js";
import { createGame } from "../src/game.js";
import { readableGames, recordedEngine } from "./support/recorded-analysis.js";

const EVERY = 6;
const NO_ENGINE = {
  evaluate(fen, nodes) {
    throw new Error(`Asked the engine for ${nodes} nodes at ${fen}`);
  },
};
const PLAYED = createGame({
  site: "chesscom",
  id: "1",
  side: "white",
  result: "won",
  ending: "resignation",
  players: { you: {}, opponent: {} },
  moves: ["e4", "e5", "Qh5", "Ke7"],
});
const [START, , BEFORE_QUEEN, , LAST] = PLAYED.positions;
const AFTER_KNIGHT = "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2";
const ANSWERS = {
  [`10000 ${START}`]: { cp: 30, mate: null, pv: ["e2e4"] },
  [`10000 ${LAST}`]: { cp: null, mate: 1, pv: ["h5e5"] },
  [`100000 ${passTurn(BEFORE_QUEEN)}`]: { cp: -45, mate: null, pv: ["g8f6", "b1c3"] },
  [`400000 ${LAST}`]: { cp: null, mate: 1, pv: ["h5e5"] },
  [`10000 ${AFTER_KNIGHT}`]: { cp: -2400, mate: null, pv: ["b8c6"] },
};
const PACKED = "1QHAAAAAAfS*FACO8-tBS*CAEfSnk*IACGVAB*";

function remember(engine, known = {}) {
  const answers = { ...known };
  return {
    answers,
    async evaluate(fen, nodes) {
      const question = `${nodes} ${fen}`;
      answers[question] ??= await engine.evaluate(fen, nodes);
      return answers[question];
    },
  };
}

async function readOnCard(game) {
  const engine = remember(recordedEngine(game));
  const story = await analyseGame(game, engine, { onlyTheStory: true });
  return { story, answers: engine.answers, packed: packAnswers(game, engine.answers) };
}

test("tells the card's story on the website without asking the engine", async () => {
  for (const game of readableGames()) {
    const { story, answers, packed } = await readOnCard(game);
    const known = unpackAnswers(game, packed);

    expect(Object.keys(known).toSorted()).toEqual(Object.keys(answers).toSorted());
    expect(await analyseGame(game, remember(NO_ENGINE, known), { onlyTheStory: true })).toEqual(story);
  }
});

test("explains the other key moves as if the website had read the whole game", async () => {
  for (const game of readableGames().filter((_, i) => i % EVERY === 0)) {
    const { packed } = await readOnCard(game);
    const engine = remember(recordedEngine(game), unpackAnswers(game, packed));

    expect(await analyseGame(game, engine)).toEqual(await analyseGame(game, recordedEngine(game)));
  }
});

test("still reads the first format, which released extensions keep making", () => {
  const known = unpackAnswers(PLAYED, PACKED);

  expect(packAnswers(PLAYED, ANSWERS)).toEqual(PACKED);
  expect(Object.keys(known).toSorted()).toEqual(Object.keys(ANSWERS).toSorted());
  for (const [question, { cp, mate, pv }] of Object.entries(ANSWERS)) {
    expect(winningChance(known[question])).toEqual(winningChance({ cp, mate }));
    expect(known[question].mate).toEqual(mate);
    expect(known[question].pv).toEqual(question.startsWith("10000 ") ? [] : pv);
  }
});

test.each([
  ["a pawn up", { cp: 100, mate: null }, { cp: 100, mate: null }],
  ["far beyond what a chance can show", { cp: -7300, mate: null }, { cp: -1000, mate: null }],
  ["level", { cp: 0, mate: null }, { cp: 0, mate: null }],
  ["checkmate on the board", { cp: null, mate: 0 }, { cp: null, mate: 0 }],
  ["the longest mate", { cp: null, mate: 1000 }, { cp: null, mate: 1000 }],
  ["being mated", { cp: null, mate: -3 }, { cp: null, mate: -3 }],
])("carries a score that's %s", (_, score, expected) => {
  const question = `10000 ${START}`;

  expect(unpackAnswers(PLAYED, packAnswers(PLAYED, { [question]: { ...score, pv: [] } }))).toEqual({
    [question]: { ...expected, pv: [] },
  });
});

test("carries every size of search that the analysis makes", () => {
  const asked = Object.values(NODES).map((nodes) => `${nodes} ${LAST}`);
  const answers = Object.fromEntries(asked.map((question) => [question, { cp: 20, mate: null, pv: [] }]));

  expect(unpackAnswers(PLAYED, packAnswers(PLAYED, answers))).toEqual(answers);
});

test.each([
  ["nothing", null],
  ["a newer format", PACKED.replace("1", "2")],
  ["one that was cut off", PACKED.slice(0, -3)],
  ["one of another game", PACKED.replace("AAAAAA", "AAAA")],
  ["a move that can't be played", PACKED.replace("8-tBS", "8-tBA")],
  ["a position that isn't there", PACKED.replace("*CAE", "*CzE")],
  ["a score that can't be", PACKED.replace("GVAB", "GV__")],
  ["half a move", PACKED.replace("8-tBS", "8-tB")],
  ["a move without its score", PACKED.replace("GVAB", "GV")],
  ["a search that isn't known", PACKED.replace("*CAE", "*_AE")],
])("asks the engine again instead of trusting %s", (_, packed) => {
  expect(unpackAnswers(PLAYED, packed)).toBeNull();
});
