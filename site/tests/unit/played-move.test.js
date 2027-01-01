import { NODES } from "@insights/analysis.js";
import { explainPlayed, playedAt, verdictOf } from "@/game/played-move.js";
import { describeCard } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, readableGames, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { GAPS } from "./support/gaps.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

const EVERY_FEW = 10;
const texts = Object.keys(LANGUAGES).map(createText);

const engineFor = (game) => ({
  evaluate: (fen) =>
    game.positions.includes(fen) ? recordedEngine(game).evaluate(fen, NODES.read) : sayItIsLosing(fen),
});

const cardsFor = (game, analysis, played) =>
  texts.map((text) =>
    describeCard(text, game, analysis, {
      view: { mode: "game", selected: played.ply },
      moment: null,
      quiz: null,
      isOrdinary: true,
      played,
      turn: null,
    }),
  );

test.each([
  ["ordinary", { mine: true, before: 50, after: 46 }],
  ["ordinary", { mine: true, before: 50, after: 60 }],
  ["inaccurate", { mine: true, before: 50, after: 45 }],
  ["slip", { mine: true, before: 50, after: 40 }],
  ["ordinary", { mine: true, before: 10, after: 0 }],
  ["ordinary", { mine: false, before: 50, after: 40 }],
  ["slip", { mine: false, before: 50, after: 60 }],
  ["ordinary", { mine: false, before: 90, after: 100 }],
])("calls a move %s when the chances go %o", (verdict, chances) => {
  expect(verdictOf(chances)).toBe(verdict);
});

test("has a card for every move of every game, in every language, before and after it's explained", async () => {
  const problems = [];
  for (const { id } of readableGames()) {
    const { game, analysis } = await analyseRecorded(id);
    const plies = game.moves.map((_, ply) => ply);
    const explained = new Map(
      await Promise.all(
        plies
          .filter((ply) => ply % EVERY_FEW === 0)
          .map(async (ply) => [ply, await explainPlayed(engineFor(game), game, ply)]),
      ),
    );
    for (const ply of plies) {
      for (const reason of [undefined, explained.get(ply)]) {
        const cards = cardsFor(game, analysis, playedAt(game, analysis, ply, reason));
        const words = cards.flatMap(({ heading, swing, sentences }) => [heading, swing ?? "", ...sentences]);
        const gaps = words.filter((text) => typeof text !== "string" || GAPS.test(text));
        if (gaps.length > 0) problems.push([id, ply, ...gaps]);
      }
    }
  }
  expect(problems).toEqual([]);
}, 60_000);
