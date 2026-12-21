import { analyseGame } from "../src/analysis.js";
import { isConcrete } from "../src/explain.js";
import { notation } from "../src/board.js";
import { findHook } from "../src/hook.js";
import { readAnswers, readGames, toGame } from "./support/games.js";
import { createRecordedEngine } from "./support/recorded-engine.js";
import { checkHeadline, checkReason } from "./support/truth.js";

const answers = readAnswers();
const recorded = readGames().filter(({ recorded: isRecorded }) => isRecorded);

const analyses = new Map();
function analyse(data) {
  if (!analyses.has(data.id)) {
    const game = toGame(data);
    analyses.set(data.id, analyseGame(game, createRecordedEngine(game, answers[data.id])));
  }
  return analyses.get(data.id);
}

describe.each(recorded.map((data) => [data.id, data]))("%s", (_, data) => {
  const game = toGame(data);
  let analysis;

  beforeAll(async () => {
    analysis = await analyse(data);
  });

  test("tells the expected story", () => {
    expect(summarise(game, analysis)).toMatchSnapshot();
  });

  test("only says what's true on the board", () => {
    expect(checkHeadline(game, analysis)).toEqual([]);
    expect(analysis.moments.flatMap((moment) => checkReason(game, moment))).toEqual([]);
  });

  test("gives every moment a move that was really played", () => {
    for (const { ply, mine, before, after } of analysis.moments) {
      expect(game.moves[ply].mine).toEqual(mine);
      expect(before).toBeGreaterThanOrEqual(0);
      expect(after).toBeLessThanOrEqual(100);
    }
  });
});

test("never recommends the move that was played", async () => {
  for (const data of recorded) {
    const game = toGame(data);
    const { moments } = await analyse(data);
    for (const { ply, reason } of moments) {
      if (reason.kind !== "notAMistake") expect(reason.bestUci).not.toEqual(game.moves[ply].uci);
    }
  }
});

test("gives most turning moves a concrete reason", async () => {
  const turns = [];
  for (const data of recorded) {
    const { moments } = await analyse(data);
    turns.push(...moments.filter(({ isTurn }) => isTurn));
  }

  const explained = turns.filter(({ reason }) => isConcrete(reason));

  expect(turns.length).toBeGreaterThan(30);
  expect(explained.length / turns.length).toBeGreaterThanOrEqual(0.65);
});

function summarise(game, { story, level, accuracy, moments }) {
  const { kind, ...headline } = story.headline ?? { kind: "none" };
  return [
    `${game.result} by ${game.ending}: ${story.kind}, ${level}`,
    `${story.isFinal ? "decided, " : ""}headline: ${[kind, ...Object.values(headline).map((value) => (Number.isFinite(value) ? Math.round(value) : value))].join(" ")}`,
    `card: ${findHook(game)?.kind ?? "none"}`,
    `accuracy: ${accuracy.you} and ${accuracy.opponent}`,
    ...moments.map(
      ({ ply, mine, isTurn, isOnCard, before, after, reason }) =>
        `${isTurn ? "*" : " "}${isOnCard ? "+" : " "}${mine ? "you" : "they"} ${notation(ply, game.moves[ply].san)} ${Math.round(before)}>${Math.round(after)} ${reason.kind}`,
    ),
  ].join("\n");
}
