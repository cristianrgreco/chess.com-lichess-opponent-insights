import explain from "@insights/explain.js?raw";
import { REASONS, STORIES } from "@/game/reasons.js";
import { HASTY, patternOf } from "@/library/patterns.js";
import { LANGUAGES } from "@/text/index.js";

const kinds = Object.keys(REASONS);
const patterns = [...Object.values(REASONS), ...Object.values(STORIES)].flatMap(({ pattern }) => pattern ?? []);

test("knows every reason that a game can be explained with", () => {
  const explained = Array.from(explain.matchAll(/kind: "(\w+)"/g), ([, kind]) => kind);

  expect(kinds.toSorted()).toEqual([...new Set(explained)].toSorted());
});

describe.each(Object.entries(LANGUAGES))("in %s", (code, { messages }) => {
  test("says why for every reason, to the player and about the opponent", () => {
    const aboutOpponent = kinds.filter((kind) => !REASONS[kind].isOnlyForYou);
    const needed = [...kinds.map((kind) => `why_${kind}`), ...aboutOpponent.map((kind) => `their_${kind}`)];

    expect(needed.filter((key) => !messages[key])).toEqual([]);
  });

  test("has a name for every pattern", () => {
    const needed = [...patterns, HASTY, "betterMove"].map((pattern) => `pattern_${pattern}`);

    expect(needed.filter((key) => !messages[key])).toEqual([]);
  });
});

describe("the kind of mistake that a lost game counts as", () => {
  const PLY = 20;
  const blitz = { initial: 180, moves: [] };
  const turnWith = (kind, turn) => [{ isTurn: true, mine: true, ply: PLY, reason: { kind }, ...turn }];
  const kindOf = ({ initial = 180, spent = 2, clock = 120, reason = "better", turn } = {}) => {
    const moves = Array.from({ length: PLY + 1 }, () => ({ spent, clock }));
    return patternOf({ initial, moves }, { story: { kind: "winningUntil" }, moments: turnWith(reason, turn) });
  };

  test("is its story's first, then its turning move's", () => {
    const moments = turnWith("fork");

    expect(patternOf(blitz, { story: { kind: "outOfTimeAhead" }, moments })).toEqual("clock");
    expect(patternOf(blitz, { story: { kind: "winningUntil" }, moments })).toEqual("tactic");
    expect(patternOf(blitz, { story: { kind: "winningUntil" }, moments: [] })).toEqual("betterMove");
  });

  test("is a move played too fast when nothing else is wrong with it, and there was time to think", () => {
    expect(kindOf()).toEqual("hasty");
    expect(kindOf({ spent: 3, clock: 60 })).toEqual("hasty");
    expect(kindOf({ reason: "lostAdvantage" })).toEqual("hasty");
  });

  test.each([
    ["the reason says more", { reason: "pieceLeft" }, "danger"],
    ["the player thought for longer", { spent: 3.1 }, "betterMove"],
    ["the player had under a minute left", { clock: 59 }, "betterMove"],
    ["the player had little left of a long game", { initial: 1800, clock: 170 }, "betterMove"],
    ["everything is fast, as in bullet", { initial: 120, clock: 100 }, "betterMove"],
    ["the game has no clocks", { spent: null, clock: null }, "betterMove"],
    ["it was the opponent's move", { turn: { mine: false } }, "betterMove"],
    ["the move was fine", { reason: "notAMistake" }, "betterMove"],
  ])("isn't a move played too fast when %s", (_, game, kind) => {
    expect(kindOf(game)).toEqual(kind);
  });
});
