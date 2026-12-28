import { arrowOf, turnOf } from "@/game/moments.js";
import { readExampleAnswers } from "@/library/example-answers.js";
import EXAMPLES from "@/pages/examples.json";
import { describeHeadline, describeReason, moveName } from "@/text/describe.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded } from "../../../insights/tests/support/recorded-analysis.js";
import { answersFor, readExample } from "../../scripts/record-examples.js";

const idOf = ({ address }) => address.match(/^\/\w+\/([\w-]+)/)[1];

test.each(EXAMPLES.map((example) => [idOf(example), example]))(
  "the home page says what the site says about %s",
  async (id, { headline, why, arrow, outcome, move, before, after, fen }) => {
    const { game, analysis } = await analyseRecorded(id);
    const turn = turnOf(analysis);

    for (const code of Object.keys(LANGUAGES)) {
      const text = createText(code);
      expect(headline[code]).toEqual(describeHeadline(text, game, analysis));
      expect(why[code]).toEqual(describeReason(text, game, turn, analysis.level));
      expect(text.has(outcome)).toBe(true);
    }
    expect(outcome).toEqual(game.result === "drew" ? "drew" : `row_${game.result}_${game.ending}`);
    expect(arrow).toEqual(arrowOf(turn));
    expect({ move, before, after, fen }).toEqual({
      move: moveName(game, turn.ply),
      before: Math.round(turn.before),
      after: Math.round(turn.after),
      fen: game.positions[turn.ply + 1],
    });
  },
);

test.each(EXAMPLES.map((example) => [idOf(example), readExample(example)]))(
  "Stockfish's answers for %s are the ones last recorded",
  async (_, game) => {
    expect(await readExampleAnswers(game), 'Run "npm run record-examples"').toEqual(await answersFor(game));
  },
);

test("every example tells a different story, without anybody's name", () => {
  expect(new Set(EXAMPLES.map(({ headline }) => headline.en)).size).toEqual(EXAMPLES.length);
  for (const { address } of EXAMPLES) expect(address).toContain("&you=You&them=Opponent&");
});
