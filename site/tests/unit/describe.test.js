import { isObvious } from "@insights/best-move.js";
import { LEVELS, tellStory } from "@insights/story.js";
import {
  describeAdvice,
  describeChance,
  describeDecision,
  describeHeadline,
  describeOpponent,
  describeMoment,
  describeOpening,
  describeOutcome,
  describeReason,
  formatTimeControl,
  nameMove,
} from "@/text/describe.js";
import { bestLineOf } from "@/game/lines.js";
import { howItTurned, isRepeatedByYourMiss, slipBehindSuccess, turnOf } from "@/game/moments.js";
import { quizOf } from "@/game/quiz.js";
import { hasBetterMove, playableMoves, showQuiz } from "@/game/puzzle.js";
import { showLine, showMain, showMoment } from "@/game/view.js";
import { answerWhatIf, chanceOfTry, judgedTry } from "@/game/what-if.js";
import { startLine } from "@/hooks/useLinePlayback.js";
import { describeCard } from "@/text/describe-card.js";
import { createText, LANGUAGES } from "@/text/index.js";
import { analyseRecorded, recordedGames } from "../../../insights/tests/support/recorded-analysis.js";
import { answerWith, askQuiz, playMove, withAnswer } from "./support/answered.js";
import { GAPS } from "./support/gaps.js";
import { sayItIsLosing } from "./support/say-it-is-losing.js";

const GAMES_BY_STORY = {
  thrownAway: "chesscom-031",
  lostInOneMove: "chesscom-054",
  lostEarly: "chesscom-071",
  missedChance: "chesscom-036",
  outplayed: "chesscom-073",
  outOfTimeAhead: "chesscom-047",
  resignedEven: "lichess-130",
  comeback: "chesscom-010",
  steadyWin: "chesscom-053",
  wonByTheirMistake: "chesscom-028",
  punishedMistake: "chesscom-023",
  savedByClock: "chesscom-039",
  savedDraw: "chesscom-048",
  winNotTaken: "chesscom-062",
  evenDraw: "chesscom-077",
  tooShort: "lichess-193",
};
const GAMES_BY_CARD = {
  missedMate: "chesscom-037",
  theyMissedMate: "lichess-106",
  missedPiece: "lichess-113",
  theyMissedPiece: "chesscom-046",
  longThink: "chesscom-082",
};

const PLURAL_FORM = /_(?:one|few|many|other)$/;
const PLACEHOLDERS = /\{(\w+)(?::\w+)?\}/g;
const SAME_DETAIL = { movesCount: "moves" };
const LONGEST_HEADLINE = 50;

let analysed;
beforeAll(async () => {
  analysed = await Promise.all(recordedGames().map(({ id }) => analyseRecorded(id)));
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
    ...analysis.moments.map((moment) => describeReason(text, game, moment, analysis.level)),
  ].filter((sentence) => sentence !== null);
};

describe.each(Object.keys(LANGUAGES))("in %s", (code) => {
  const text = createText(code);

  test("describes every recorded game without gaps", () => {
    for (const { game, analysis } of analysed) {
      for (const sentence of describeEverything(text, game, analysis)) {
        expect(sentence).not.toMatch(GAPS);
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

test("the recorded games tell every story, and every kind of card", () => {
  const analyses = new Map(analysed.map(({ game, analysis }) => [game.id, analysis]));

  for (const [story, id] of Object.entries(GAMES_BY_STORY)) expect(analyses.get(id).story.kind).toEqual(story);
  for (const [card, id] of Object.entries(GAMES_BY_CARD)) expect(analyses.get(id).hook.kind).toEqual(card);
  const told = new Set(analysed.map(({ analysis }) => analysis.story.kind));
  expect(new Set(Object.keys(GAMES_BY_STORY))).toEqual(told);
});

test("names the player's own move as the chance, and not the slip that gave it", () => {
  const text = createText("en");
  const read = (id) => analysed.find(({ game }) => game.id === id);
  const headingOf = ({ game, analysis }) => describeDecision(text, game, analysis).heading;
  const asWhite = read("chesscom-006");
  const { turn } = asWhite.analysis.story;
  const resignedAtOnce = { ...asWhite.game, moves: asWhite.game.moves.slice(0, turn + 1) };

  expect(headingOf(asWhite)).toEqual("You took your chance on move 31");
  expect(headingOf(read("chesscom-035"))).toEqual("Move 13 was your chance");
  expect(headingOf(read("chesscom-005"))).toEqual("You took your chance on move 4");
  expect(headingOf({ ...asWhite, game: resignedAtOnce })).toEqual("Move 30 was your chance");
});

test("says that the player took their chance with a move that was as good as the best one", () => {
  const { game, analysis } = analysed.find(({ game }) => game.id === "chesscom-035");
  const { turn } = analysis.story;
  const chances = analysis.chances.map((chance, ply) => (ply === turn + 2 ? analysis.chances[turn + 1] : chance));
  const decision = describeDecision(createText("en"), game, { ...analysis, chances });

  expect(decision.heading).toEqual("You took your chance on move 13");
  expect(decision.sentences.join(" ")).toMatch(/which was good too/);
});

test("says the same about an answer from the game as when it's tried on the board, though Stockfish looks again", async () => {
  const text = createText("en");
  const AS_GOOD = "which was good too.";
  const verdictOnBoard = ({ quiz, step, attempt }) => {
    if (!attempt.isGood) return "";
    return hasBetterMove({ quiz, step, attempt }) ? "Good, but there was better." : AS_GOOD;
  };
  const answers = analysed.flatMap(({ game, analysis }) =>
    analysis.moments
      .filter(({ ply, mine }) => !mine && game.moves[ply + 1])
      .map((moment) => ({ game, analysis, moment, quiz: quizOf(game, analysis, moment) }))
      .filter(({ quiz, moment }) => quiz?.isReply && game.moves[moment.ply + 1].san !== quiz.answer),
  );

  expect(answers.length).toBeGreaterThan(10);
  for (const { game, analysis, moment, quiz } of answers) {
    const said = describeMoment(text, game, { ...analysis, hook: null }, moment).join(" ");
    const praise = /which was good too\.|Good, but there was better\./.exec(said)?.[0] ?? "";
    const question = askQuiz(quiz);
    const { san } = game.moves[moment.ply + 1];
    const move = playableMoves(quiz.fen).find((playable) => playable.san === san);
    const asked = playMove(game, question, move, question);
    const view = withAnswer(asked, move, await answerWhatIf({ evaluate: sayItIsLosing }, game, asked, move));
    const verdict = verdictOnBoard(judgedTry(view));

    expect(chanceOfTry(view)).toEqual(analysis.chances[moment.ply + 2]);
    if (praise || verdict === AS_GOOD) expect([game.id, san, verdict]).toEqual([game.id, san, praise]);
  }
});

test("calls the best answer a chance taken, even when Stockfish then liked the position less", () => {
  const { game, analysis } = analysed.find(({ game }) => game.id === "chesscom-006");
  const { turn } = analysis.story;
  const chances = analysis.chances.map((chance, ply) => (ply === turn + 2 ? analysis.chances[turn + 1] - 8 : chance));

  expect(describeDecision(createText("en"), game, { ...analysis, chances }).heading).toEqual(
    "You took your chance on move 31",
  );
});

test("calls it neither taken nor missed when the player's answer got most of the chance", () => {
  const { game, analysis } = analysed.find(({ game }) => game.id === "chesscom-035");
  const { turn } = analysis.story;
  const chances = analysis.chances.map((chance, ply) => (ply === turn + 2 ? analysis.chances[turn + 1] - 8 : chance));
  const decision = describeDecision(createText("en"), game, { ...analysis, chances });

  expect(decision.heading).toEqual("Move 12 was the turning point");
  expect(decision.sentences.join(" ")).toMatch(/Good, but there was better\./);
});

test("doesn't praise taking a piece that was left standing as a chance taken, whether or not it was the best move", () => {
  const { game, analysis } = analysed.find(({ game }) => game.id === "chesscom-035");
  const { turn } = analysis.story;
  const { reply, replyUci } = analysis.moments.find(({ isTurn }) => isTurn).reason;
  const tookIt = game.moves.map((move, ply) => (ply === turn + 1 ? { ...move, uci: replyUci, san: reply } : move));
  const chances = analysis.chances.map((chance, ply) => (ply === turn + 2 ? analysis.chances[turn + 1] : chance));
  const headingWhenBestIs = (best) => {
    const moments = analysis.moments.map((moment) =>
      moment.isTurn ? { ...moment, reason: { ...moment.reason, replyUci: best } } : moment,
    );
    return describeDecision(createText("en"), { ...game, moves: tookIt }, { ...analysis, chances, moments }).heading;
  };

  expect(headingWhenBestIs(replyUci)).toEqual("Move 12 was the turning point");
  expect(headingWhenBestIs("a2a3")).toEqual("Move 12 was the turning point");
});

test.each([
  [45, "Level, but out of time"],
  [72, "Winning, but out of time"],
])(
  "says of a player who resigned at %i%% with a second left that they resigned, and not that time ran out",
  (end, title) => {
    const { game, analysis } = analysed.find(({ game }) => game.id === "lichess-130");
    const chances = [...analysis.chances.slice(0, -1), end];
    const clocks = game.moves.map((move) => ({ ...move, clock: 1 }));
    const story = tellStory({ ...game, moves: clocks }, chances);
    const text = createText("en");

    expect(story.kind).toEqual("resignedNoTime");
    expect(describeHeadline(text, game, { ...analysis, story, chances })).toEqual(title);
    const { sentences } = describeDecision(text, { ...game, moves: clocks }, { ...analysis, story, chances });
    expect(sentences.join(" ")).toMatch(new RegExp(`${end}% when you resigned`));
  },
);

test.each([
  ["won", "steadyWin", "wonLevel", "Level at the end, but you won", /^Nothing to fix/],
  [
    "lost",
    "lostUnexplained",
    "lostAhead",
    "Ahead at the end, but you lost",
    /^This position wasn’t lost\. If you resigned/,
  ],
])("doesn't say why a game was %s when nobody knows", (result, kind, headline, title, advice) => {
  const text = createText("en");
  const [{ game: recorded, analysis: read }] = analysed;
  const game = { ...recorded, site: "lichess", result, ending: "unknown" };
  const analysis = {
    ...read,
    chances: [50, 55],
    moments: [],
    story: { kind, turn: null, headline: { kind: headline } },
  };
  const move = Math.ceil(game.moves.length / 2);

  expect(describeHeadline(text, game, analysis)).toEqual(title);
  expect(describeDecision(text, game, analysis).sentences).toEqual([
    `Your chances were 55% when the game ended on move ${move}.`,
    "Lichess has no record of how it ended.",
  ]);
  expect(describeDecision(text, { ...game, ending: "other" }, analysis).sentences).toHaveLength(1);
  expect(describeAdvice(text, game, analysis)).toMatch(advice);
});

test.each([
  ["won", "comeback", "comeback", /^You kept playing from a losing position/],
  ["drew", "savedDraw", "savedDraw", /^You were losing, and you held on/],
  ["drew", "winNotTaken", "drawYouWereBetter", /^No single move let it go/],
])("gives advice that fits when a game was %s bit by bit: %s", (result, kind, headline, advice) => {
  const [{ game, analysis: read }] = analysed;
  const story = { kind, turn: null, headline: { kind: headline, low: 5 } };

  expect(describeAdvice(createText("en"), { ...game, result }, { ...read, moments: [], story })).toMatch(advice);
});

test.each([
  [70, "winning"],
  [69, "better"],
  [60, "better"],
  [59, "even"],
  [41, "even"],
  [40, "worse"],
  [31, "worse"],
  [30, "losing"],
])("calls a chance of %i in 100 %s, as the headlines do", (chance, word) => {
  expect(describeChance(createText("en"), chance)).toEqual(word);
});

test("names an opponent without an account in each language", () => {
  const game = { players: { opponent: { name: null, rating: null } } };

  expect(describeOpponent(createText("en"), game)).toEqual("against an anonymous player");
  expect(describeOpponent(createText("ru"), game)).toEqual("в партии с анонимом");
});

test("both languages have the same messages, with the same details", () => {
  const detailsOf = ({ messages }) => {
    const details = {};
    for (const [key, message] of Object.entries(messages)) {
      const names = Array.from(message.matchAll(PLACEHOLDERS), ([, name]) => SAME_DETAIL[name] ?? name);
      const name = key.replace(PLURAL_FORM, "");
      details[name] = new Set([...(details[name] ?? []), ...names]);
    }
    return details;
  };

  expect(detailsOf(LANGUAGES.ru)).toEqual(detailsOf(LANGUAGES.en));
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
        isSelfEvident: Boolean(game.moves[moment.ply + 1]) && isObvious(game, moment.ply + 1),
      })),
  );
  const found = answers.filter(({ isFound }) => isFound);
  const praised = found.filter(({ sentences }) => /^It took you/.test(sentences.at(-1)));

  expect(answers.length).toBeGreaterThan(20);
  expect(praised).toEqual(found.filter(({ isSelfEvident }) => !isSelfEvident));
  expect(praised.length).toBeLessThan(found.length);
  for (const { sentences } of answers.filter(({ isFound, isLast }) => !isFound && !isLast)) {
    expect(sentences.at(-1)).toMatch(/^You played/);
  }
});

describe("another answer to their mistake than the best one", () => {
  const describeWith = ({ before, after, left, level = LEVELS.strong, code = "en" }) => {
    const { game, analysis } = analysed.find(({ game: { id } }) => id === "chesscom-014");
    const moment = { ...analysis.moments.find(({ ply }) => ply === 28), before, after };
    const chances = analysis.chances.map((chance, ply) => (ply === moment.ply + 2 ? left : chance));
    return describeMoment(createText(code), game, { ...analysis, hook: null, chances, level }, moment).at(-1);
  };

  test.each([
    ["was as good", { before: 40, after: 80, left: 76 }, "You played Bh6, which was good too."],
    ["got most of the chance", { before: 40, after: 80, left: 75 }, "You played Bh6. Good, but there was better."],
    [
      "got most of it, at the limit",
      { before: 40, after: 80, left: 71 },
      "You played Bh6. Good, but there was better.",
    ],
    ["got half of a small chance", { before: 60, after: 76, left: 68 }, "You played Bh6, which left you at 68%."],
    ["was a slip itself", { before: 20, after: 90, left: 79 }, "You played Bh6, which left you at 79%."],
    ["missed the chance", { before: 50, after: 90, left: 14.4 }, "You played Bh6, which left you at 14%."],
  ])("%s", (_, chances, said) => {
    expect(describeWith(chances)).toEqual(said);
  });

  test("leaves out the percentage for a beginner", () => {
    expect(describeWith({ before: 50, after: 90, left: 14, level: LEVELS.plain })).toEqual(
      "You played Bh6, and were losing.",
    );
    expect(describeWith({ before: 50, after: 90, left: 14, level: LEVELS.plain, code: "ru" })).toEqual(
      "Вы сыграли Bh6 и стояли на проигрыш.",
    );
  });
});

test.each([
  ["stalemate", "You drew by stalemate as White.", "Пат и ничья, вы играли за белых."],
  ["repetition", "You drew by repetition as White.", "Ничья повторением ходов, вы играли за белых."],
  ["other", "You drew as White.", "Ничья, вы играли за белых."],
])("says how a game was drawn: %s", (ending, ...expected) => {
  const outcomes = ["en", "ru"].map((code) =>
    describeOutcome(createText(code), { result: "drew", ending, side: "white" }),
  );

  expect(outcomes).toEqual(expected);
});

test("only says stalemate about a move that was one", () => {
  const text = createText("en");
  const say = (ending) => {
    const moment = { ply: 0, mine: true, reason: { kind: "stalemate" } };
    return describeReason(text, { ending, moves: [{ san: "Qf7", uci: "f3f7" }] }, moment, "middle");
  };

  expect(say("stalemate")).toEqual("1.Qf7 is stalemate, which is a draw at once.");
  expect(say("repetition")).toEqual("1.Qf7 is a draw at once.");
});

test.each([
  ["repetition", "look for a new plan before the same position comes up three times."],
  ["agreement", "look for a way to play on."],
  ["time", "When your time is low, play the simplest safe move you see."],
  ["other", "Look for a quicker way to win a position like this."],
])("tells a player who drew a won game what to do next time: %s", (ending, advice) => {
  const game = { result: "drew", ending, moves: [] };
  const story = { kind: "winNotTaken", headline: { kind: "winningDraw" } };

  const moments = [{ ply: 0, mine: true, before: 90, after: 50, reason: { kind: "pieceLeft", piece: "n" } }];

  expect(describeAdvice(createText("en"), game, { story, moments, chances: [50, 90] })).toContain(advice);
});

test.each([
  [{ initial: 300, increment: 0 }, "5+0"],
  [{ initial: 30, increment: 0 }, "½+0"],
  [{ initial: 20, increment: 1 }, "0:20+1"],
  [{ initial: 150, increment: 2 }, "2:30+2"],
])("names the time control %j", (timeControl, expected) => {
  expect(formatTimeControl(timeControl)).toEqual(expected);
});

const tease = async (check) => {
  for (const code of Object.keys(LANGUAGES)) {
    const text = createText(code);
    for (const { game, analysis } of analysed)
      for (const moment of analysis.moments) await check({ text, game, analysis, moment });
  }
};

test("never gives a puzzle's answer away before it's asked for", async () => {
  let puzzles = 0;
  await tease(({ text, game, analysis, moment }) => {
    const quiz = quizOf(game, analysis, moment);
    if (!quiz?.answer || analysis.level === "plain") return;
    puzzles++;
    const shown = moment.isTurn
      ? [describeDecision(text, game, analysis).sentences.join(" "), describeAdvice(text, game, analysis)]
      : [describeMoment(text, game, analysis, moment).join(" ")];
    const others = analysis.moments
      .filter((other) => other !== moment && !isRepeatedByYourMiss(other, analysis.moments))
      .map((other) => describeMoment(text, game, analysis, other).join(" "));
    if (moment.isTurn) shown.push(...others.filter((other) => other.includes(nameMove(quiz.ply, quiz.answer))));
    const moves = shown.flatMap((sentence) => sentence.replaceAll("\u2060", "").split(/[\s…:,.]+/));
    expect(moves, `${game.id} ${moment.ply}`).not.toContain(quiz.answer);
  });
  expect(puzzles).toBeGreaterThan(40);
});

const KINDS = Object.keys(LANGUAGES.en.messages).flatMap((key) => key.match(/^why_([A-Za-z]+)$/)?.[1] ?? []);
const VARIANTS = {
  allowsMate: [{ moves: 1 }, { moves: 3 }],
  missesMate: [{ moves: 1 }, { moves: 3 }],
  better: [{}, { reply: null }],
};
const ANSWER = "e8=Q#";
const OTHER = "Kh2";
const PIECES = { piece: "n", by: "b", given: "r", betterPiece: "b", targets: ["k", "r"] };
const TRADE = { gain: [{ piece: "n", count: 1 }], price: [] };

const reasonFor = (kind, mine) => ({
  ...PIECES,
  ...TRADE,
  kind,
  within: 1,
  square: kind === (mine ? "missesPromotion" : "promotion") ? "e8" : "a1",
  best: mine ? ANSWER : OTHER,
  reply: mine ? OTHER : ANSWER,
  threat: mine ? OTHER : ANSWER,
});

describe.each(Object.keys(LANGUAGES))("in %s, before the answer is asked for", (code) => {
  const text = createText(code);

  test.each(KINDS.flatMap((kind) => (VARIANTS[kind] ?? [{}]).map((variant) => [kind, variant])))(
    "%s %j doesn't give it away",
    (kind, variant) => {
      const [{ game }] = analysed;
      for (const mine of [true, false]) {
        const ply = game.moves.findIndex((move) => move.mine === mine);
        const moment = { ply, mine, reason: { ...reasonFor(kind, mine), ...variant } };
        for (const level of Object.values(LEVELS)) {
          expect(describeReason(text, game, moment, level)).not.toContain("e8");
        }
      }
    },
  );
});

test("tells the whole reason once the answer is out", async () => {
  await tease(({ text, game, analysis, moment }) => {
    if (!moment.reason.kind.startsWith("misses") || !moment.mine || analysis.level === "plain") return;
    const sentence = describeReason(text, game, moment, analysis.level, { isRevealed: true });
    expect(sentence).toContain(moment.reason.best);
  });
});

test("points a winner at the biggest slip that they got away with", () => {
  const text = createText("en");
  const lucky = analysed.filter(({ game, analysis }) => slipBehindSuccess(game, analysis));

  expect(lucky.length).toBeGreaterThan(5);
  for (const { game, analysis } of lucky) {
    expect(game.result).not.toEqual("lost");
    expect(describeAdvice(text, game, analysis)).toMatch(/^You got away with|got you into trouble first/);
  }
});

test("only says that a move decided the game when the player never got back to level", () => {
  const headingFor = (isFinal, before) =>
    howItTurned({ result: "lost" }, { story: { isFinal } }, { mine: true, before });

  expect(headingFor(true, 88)).toEqual("decided");
  expect(headingFor(false, 88)).toEqual("letGo");
  expect(headingFor(false, 72)).toEqual("lostLead");
});

test("a button that goes back names the place, and never gives two places the same name", () => {
  const text = createText("en");
  for (const { game, analysis } of analysed) {
    const places = new Map();
    for (const chosen of [null, ...analysis.moments]) {
      const { selected, position } = chosen ? showMoment(chosen) : showMain(game, analysis);
      const moment = selected === null ? turnOf(analysis) : chosen;
      const quiz = quizOf(game, analysis, moment);
      const start = { mode: "game", selected, position };
      const [tried] = playableMoves(game.positions[position]);
      const question = quiz && showQuiz(start, quiz);
      const [answer] = quiz ? playableMoves(quiz.fen) : [];
      const states = [
        { view: start },
        { view: start, isElsewhere: moment !== null },
        { view: start, failure: { action: "showBest", problem: "download" } },
        quiz && { view: question },
        quiz && { view: answerWith(game, question, answer, { chance: 90 }) },
        tried && { view: playMove(game, start, tried) },
        moment?.reason.bestMoves && { view: showLine(start, startLine(bestLineOf(game, analysis, moment))) },
      ].filter(Boolean);
      for (const state of states) {
        const { link } = describeCard(text, game, analysis, { moment, quiz, reply: null, isRevealed: true, ...state });
        if (!link) continue;
        const isTried = link.action === "leaveTry" && position > 0;
        const isAtMoment = link.action === "backToMoment" && moment;
        const place = isTried ? position - 1 : isAtMoment ? moment.ply : "game";
        expect(places.get(link.label) ?? place, `${game.id}: ${link.label}`).toEqual(place);
        places.set(link.label, place);
      }
    }
  }
});
