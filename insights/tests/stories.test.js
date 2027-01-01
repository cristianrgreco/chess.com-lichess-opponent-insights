import { isConcrete } from "../src/explain.js";
import { notation } from "../src/board.js";
import { findHook } from "../src/hook.js";
import { tellStory } from "../src/story.js";
import { engineChecksum } from "../scripts/engine.js";
import { readAnswers } from "./support/games.js";
import { analyseRecorded, recordedGames } from "./support/recorded-analysis.js";
import { checkBest, checkHeadline, checkReason } from "./support/truth.js";

const analyseAll = () => Promise.all(recordedGames().map(({ id }) => analyseRecorded(id)));

describe.each(recordedGames().map(({ id }) => id))("%s", (id) => {
  let game, analysis;
  beforeAll(async () => {
    ({ game, analysis } = await analyseRecorded(id));
  });

  test("tells the expected story", () => {
    expect(summarise(game, analysis)).toMatchSnapshot();
  });

  test("only says what's true on the board", () => {
    expect(checkHeadline(game, analysis)).toEqual([]);
    expect(checkBest(game, analysis)).toEqual([]);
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

test("replays answers from the engine that the website and the extension ship", () => {
  expect(readAnswers().engine, 'Run "npm run record-games"').toEqual(engineChecksum());
});

test("tells every game truthfully when nobody knows how it ended", async () => {
  for (const { game, analysis } of await analyseAll()) {
    const imported = { ...game, ending: "unknown" };
    const story = tellStory(imported, analysis.chances);

    expect(checkHeadline(imported, { ...analysis, story }), game.id).toEqual([]);
  }
});

test("never recommends the move that was played", async () => {
  for (const { game, analysis } of await analyseAll()) {
    for (const { ply, reason } of analysis.moments) {
      if (reason.kind !== "notAMistake") expect(reason.bestUci).not.toEqual(game.moves[ply].uci);
    }
  }
});

test("gives most turning moves a concrete reason", async () => {
  const analysed = await analyseAll();
  const turns = analysed.flatMap(({ analysis }) => analysis.moments.filter(({ isTurn }) => isTurn));
  const explained = turns.filter(({ reason }) => isConcrete(reason));

  expect(turns.length).toBeGreaterThan(30);
  expect(explained.length / turns.length).toBeGreaterThanOrEqual(0.65);
});

const nameMove = (game, ply) => notation(ply, game.moves[ply].san);

function summarise(game, { story, level, accuracy, moments, spotted }) {
  const { kind, ...headline } = story.headline ?? { kind: "none" };
  return [
    `${game.result} by ${game.ending}: ${story.kind}, ${level}`,
    `${story.isFinal ? "decided, " : ""}headline: ${[kind, ...Object.values(headline).map((value) => (Number.isFinite(value) ? Math.round(value) : value))].join(" ")}`,
    `card: ${findHook(game)?.kind ?? "none"}`,
    `accuracy: ${accuracy.you} and ${accuracy.opponent}`,
    ...moments.map(
      ({ ply, mine, isTurn, isOnCard, before, after, reason, avoiding }) =>
        `${isTurn ? "*" : " "}${isOnCard ? "+" : " "}${mine ? "you" : "they"} ${notation(ply, game.moves[ply].san)} ${Math.round(before)}>${Math.round(after)} ${reason.kind}${avoiding ? `, ${avoiding} in 10 avoid it` : ""}`,
    ),
    ...(story.best ? [`best move: ${nameMove(game, story.best.ply + 1)}, others ${Math.round(story.best.other)}`] : []),
    ...spotted.map(({ ply, threat }) => `spotted: ${nameMove(game, ply)}${threat ? ` against ${threat}` : ""}`),
  ].join("\n");
}
