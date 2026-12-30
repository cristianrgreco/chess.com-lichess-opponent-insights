import { goalOf } from "@/library/play-out.js";
import { describePlay, describePosition } from "@/text/describe-play.js";
import { createText, LANGUAGES } from "@/text/index.js";

const GOALS = [
  { part: "opening", before: 52 },
  { part: "middlegame", before: 50 },
  { part: "middlegame", before: 75 },
  { part: "endgame", before: 50 },
  { part: "endgame", before: 90 },
];
const ENDS = ["mate", "resigned", "reached", "missed", "drawn"];
const OPTIONS = { then: [60, 40, 20], harder: 1550, canGoOn: true, countDone: 3, back: "Practice" };
const wordsOf = ({ heading, sentences, buttons = [], aim = "" }) =>
  [heading, ...sentences, ...buttons.map(({ label }) => label), aim].join(" ");

describe.each(Object.keys(LANGUAGES))("in %s", (code) => {
  const text = createText(code);
  const position = ({ part, before }) => ({
    part,
    before,
    after: 20,
    ply: 30,
    times: 2,
    goal: goalOf({ part, before }),
    game: { result: "lost", players: { opponent: { name: "rookie" } } },
  });

  test.each(GOALS)("has words for every end of a $part from $before%", (from) => {
    for (const end of ENDS) {
      const isGood = ["mate", "resigned", "reached"].includes(end);
      const play = { end, isGood, moves: 1, takenBack: 1, line: end === "mate" ? [60] : [60, 55] };
      expect(wordsOf(describePlay(text, position(from), play, OPTIONS))).not.toMatch(/undefined|NaN|[{}]/);
    }
  });

  test.each(GOALS)("introduces a $part from $before%", (from) => {
    for (const isChecked of [true, null]) {
      const card = describePosition(text, position(from), {
        rating: 1450,
        site: "Lichess",
        place: 0,
        total: 3,
        isChecked,
      });
      expect(wordsOf(card)).not.toMatch(/undefined|NaN|[{}]/);
      expect(card.aim).toContain("Lichess");
    }
  });
});

test("calls a mate what it is, and doesn't praise a draw from a winning position", () => {
  const text = createText("en");
  const headingOf = (part, before, end, isGood) =>
    describePlay(text, { goal: goalOf({ part, before }) }, { end, isGood, moves: 1, takenBack: 0, line: [50] }, OPTIONS)
      .heading;
  expect(headingOf("middlegame", 75, "mate", true)).toEqual("Checkmate");
  expect(headingOf("middlegame", 75, "drawn", false)).toEqual("Only a draw this time");
});
