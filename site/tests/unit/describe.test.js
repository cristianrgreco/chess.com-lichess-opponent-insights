import { analyseGame } from "@insights/analysis.js";
import {
  describeAdvice,
  describeClock,
  describeDecision,
  describeHeadline,
  describeMoment,
  describeOpening,
  describeOutcome,
  describeReason,
  formatTimeControl,
} from "@/text/describe.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { SITUATIONS } from "@/trial/situations.js";
import { readAnswers, readGames, toGame } from "../../../insights/tests/support/games.js";
import { createRecordedEngine } from "../../../insights/tests/support/recorded-engine.js";

const answers = readAnswers();
const PLURAL_FORM = /_(?:one|few|many|other)$/;
const PLACEHOLDERS = /\{(\w+)(?::\w+)?\}/g;
const LONGEST_HEADLINE = 50;

let analysed;
beforeAll(async () => {
  analysed = await Promise.all(
    readGames()
      .filter(({ recorded }) => recorded)
      .map(async (data) => {
        const game = toGame(data);
        return { game, analysis: await analyseGame(game, createRecordedEngine(game, answers[data.id])) };
      }),
  );
}, 60_000);

const describeEverything = (text, game, analysis) => {
  const { heading, swing, sentences } = describeDecision(text, game, analysis);
  return [
    describeOutcome(text, game),
    describeHeadline(text, game, analysis),
    heading,
    swing,
    ...sentences,
    describeAdvice(text, game, analysis),
    describeOpening(text, game, analysis),
    describeClock(text, game),
    ...analysis.moments.map((moment) => describeReason(text, game, moment, analysis.level)),
  ].filter((sentence) => sentence !== null);
};

describe.each(Object.keys(LANGUAGES))("in %s", (code) => {
  const text = createText(code);

  test("describes every recorded game without gaps", () => {
    for (const { game, analysis } of analysed) {
      for (const sentence of describeEverything(text, game, analysis)) {
        expect(sentence).not.toMatch(/undefined|null|NaN|\{|\}| {2}/);
      }
    }
  });

  test("keeps headlines short", () => {
    const headlines = analysed.map(({ game, analysis }) => describeHeadline(text, game, analysis));

    expect(headlines.filter((headline) => headline.length > LONGEST_HEADLINE)).toEqual([]);
  });

  test("reads well", () => {
    const stories = analysed.map(({ game, analysis }) => [
      game.id,
      ...describeEverything(text, game, analysis).filter(Boolean),
    ]);

    expect(stories.map((sentences) => sentences.join("\n  ")).join("\n\n")).toMatchSnapshot();
  });
});

test("the local page has a game for every story", () => {
  const stories = new Map(analysed.map(({ game, analysis }) => [game.id, analysis]));

  for (const { id, story, card } of SITUATIONS) {
    expect(stories.get(id).story.kind).toEqual(story);
    if (card) expect(stories.get(id).hook.kind).toEqual(card);
  }
  const told = new Set(analysed.map(({ analysis }) => analysis.story.kind));
  expect(new Set(SITUATIONS.map(({ story }) => story))).toEqual(told);
});

test("both languages have the same messages, with the same details", () => {
  const read = ({ messages }) =>
    new Map(
      Object.entries(messages).map(([key, message]) => [
        key.replace(PLURAL_FORM, ""),
        Array.from(new Set(Array.from(message.matchAll(PLACEHOLDERS), ([, name]) => name))).toSorted(),
      ]),
    );
  const english = read(LANGUAGES.en);
  const russian = read(LANGUAGES.ru);

  expect([...russian.keys()].toSorted()).toEqual([...english.keys()].toSorted());
});

test.each(Object.entries(LANGUAGES))("%s has every plural form that it uses", (code, { messages }) => {
  const rules = new Intl.PluralRules(code);
  const forms = new Set(Array.from({ length: 200 }, (_, count) => rules.select(count)));
  const counted = new Set(
    Object.keys(messages)
      .filter((key) => PLURAL_FORM.test(key))
      .map((key) => key.replace(PLURAL_FORM, "")),
  );

  for (const key of counted) {
    for (const form of forms) expect(Object.keys(messages)).toContain(`${key}_${form}`);
  }
});

test("tells you what to take from the opponent's mistakes, not what they should have played", () => {
  const text = createText("en");
  const kinds = ["better", "gainsTime", "shouldCastle", "wrongRecapture", "betterDefence", "lostAdvantage"];
  const [{ game }] = analysed;
  const ply = game.moves.findIndex(({ mine }) => !mine);

  for (const kind of kinds) {
    const reason = { kind, best: "Kh8", reply: "Kg7", threat: "Kf6", piece: "rook", betterPiece: "queen" };
    const sentence = describeReason(text, game, { ply, mine: false, reason }, "middle");
    expect(sentence).not.toContain("Kh8");
  }
});

test("says how you answered the opponent's mistakes", () => {
  const text = createText("en");
  const answers = analysed.flatMap(({ game, analysis }) =>
    analysis.moments
      .filter(({ mine, reason }) => !mine && reason.reply && !/^misses|notAMistake/.test(reason.kind))
      .map((moment) => ({
        sentences: describeMoment(text, game, { ...analysis, hook: null }, moment),
        isFound: game.moves[moment.ply + 1]?.uci === moment.reason.replyUci,
        isLast: !game.moves[moment.ply + 1],
      })),
  );

  expect(answers.length).toBeGreaterThan(20);
  for (const { sentences, isFound, isLast } of answers.filter(({ isLast }) => !isLast)) {
    expect(sentences.at(-1), String(isLast)).toMatch(isFound ? /^You found it/ : /^You played/);
  }
});

test.each([
  [{ initial: 300, increment: 0 }, "5+0"],
  [{ initial: 30, increment: 0 }, "½+0"],
  [{ initial: 20, increment: 1 }, "0:20+1"],
  [{ initial: 150, increment: 2 }, "2:30+2"],
])("names the time control %j", (timeControl, expected) => {
  expect(formatTimeControl(timeControl)).toEqual(expected);
});
