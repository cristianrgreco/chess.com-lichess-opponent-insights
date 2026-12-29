import { readFileSync } from "node:fs";
import path from "node:path";
import { isMissedPiece } from "@insights/hook.js";
import { turnOf } from "@site/game/moments.js";
import { markMove } from "@site/game/puzzle.js";
import { describeBoard, showMoment } from "@site/game/view.js";
import { LANGUAGES } from "@site/text/index.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { createSettledCard } from "@/postgame/create-card.js";
import { listHeadlines } from "../../headlines.js";
import { analyseRecorded, readableGames } from "../../../../../insights/tests/support/recorded-analysis.js";

const CLEARLY_BETTER = 15;
const LONGEST_MS = 60_000;
let analysed;

beforeAll(async () => {
  analysed = await Promise.all(readableGames().map(({ id }) => analyseRecorded(id, { onlyTheStory: true })));
}, LONGEST_MS);

const findCard = (game, analysis, language) => createSettledCard(game) ?? chooseCard(game, analysis, language);
const describeHookCard = ({ kind }) => `(${kind})`;

test.each(["en", "ru"])(
  "finds something to say about every game in %s",
  (language) => {
    const cards = analysed.map(({ game, analysis }) => {
      const { words, hook } = findCard(game, analysis, language);
      return `${game.id} ${words ? `${words.title}\n  ${words.text}\n  [${words.button}]` : describeHookCard(hook)}`;
    });

    expect(cards.join("\n")).not.toMatch(/undefined|NaN|null|\{|\}/);
    expect(cards.join("\n")).toMatchSnapshot();
  },
  LONGEST_MS,
);

test("only says that a piece was missed when the engine agrees", () => {
  const shown = analysed
    .map(({ game, analysis }) => ({ analysis, hook: chooseCard(game, analysis, "en").hook }))
    .filter(({ hook }) => ["missedPiece", "theyMissedPiece"].includes(hook?.kind));

  expect(shown.length).toBeGreaterThan(3);
  for (const { hook, analysis } of shown) {
    const change = hook.chance - analysis.chances[hook.ply + 1];
    expect(hook.kind === "missedPiece" ? change : -change).toBeGreaterThanOrEqual(CLEARLY_BETTER);
  }
});

test("draws the same board as the website does once the answer is known", () => {
  const stories = analysed
    .map(({ game, analysis }) => ({ game, turn: turnOf(analysis), card: chooseCard(game, analysis, "en") }))
    .filter(({ turn, card }) => !card.hook && turn);

  expect(stories.length).toBeGreaterThan(20);
  for (const { game, turn, card } of stories) {
    const { fen, marks, arrows } = describeBoard(game, showMoment(turn), turn, true);
    expect(card.position).toEqual(fen);
    expect(markMove(card.played.uci, card.played.tone)).toEqual(marks);
    expect([card.arrow].filter(Boolean)).toEqual(arrows);
  }
});

test("marks the move that missed a piece, and points at the one that took it", () => {
  const missed = analysed
    .map(({ game, analysis }) => ({ game, card: chooseCard(game, analysis, "en") }))
    .filter(({ card }) => isMissedPiece(card.hook));

  expect(new Set(missed.map(({ card }) => card.hook.kind)).size).toBe(2);
  for (const { game, card } of missed) {
    const { ply, arrow, kind } = card.hook;
    const [playedTone, arrowTone] = kind === "missedPiece" ? ["bad", "good"] : ["good", "bad"];
    expect(card).toMatchObject({
      position: game.positions[ply + 1],
      played: { uci: game.moves[ply].uci, tone: playedTone },
      arrow: { uci: arrow, tone: arrowTone },
    });
  }
});

test("links to the move that the card is about", () => {
  for (const { game, analysis } of analysed) {
    const { address, hook } = chooseCard(game, analysis, "en");
    expect(address.endsWith("&from=card")).toBe(Boolean(hook));
  }
});

test("the e2e tests measure the headlines that the website has now", () => {
  const measured = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../e2e/data/headlines.json"), "utf8"));

  for (const [code, language] of Object.entries(LANGUAGES)) {
    expect(measured[code]).toEqual(listHeadlines(code, language));
  }
});
