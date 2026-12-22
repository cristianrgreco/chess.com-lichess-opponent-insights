import explain from "@insights/explain.js?raw";
import { REASONS, STORIES } from "@/game/reasons.js";
import { patternOf } from "@/library/patterns.js";
import { LANGUAGES } from "@/text/index.js";

const kinds = Object.keys(REASONS);
const entries = [...Object.values(REASONS), ...Object.values(STORIES)];
const namesOf = (field) => [...new Set(entries.map((entry) => entry[field]).filter(Boolean))];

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

  test("has every piece of advice and a name for every pattern", () => {
    const needed = [
      ...namesOf("advice").map((advice) => `next_${advice}`),
      ...[...namesOf("pattern"), "betterMove"].map((pattern) => `pattern_${pattern}`),
    ];

    expect(needed.filter((key) => !messages[key])).toEqual([]);
  });
});

test("counts a lost game under its story first, then under its turning move", () => {
  const moments = [{ isTurn: true, reason: { kind: "fork" } }];

  expect(patternOf({ story: { kind: "outOfTimeAhead" }, moments })).toEqual("clock");
  expect(patternOf({ story: { kind: "winningUntil" }, moments })).toEqual("tactic");
  expect(patternOf({ story: { kind: "winningUntil" }, moments: [] })).toEqual("betterMove");
});
