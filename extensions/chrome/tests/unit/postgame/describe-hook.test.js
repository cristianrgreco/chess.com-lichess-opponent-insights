import { vi } from "vitest";
import { createI18n, LANGUAGES } from "../../chrome-messages.js";

const EXAMPLES = {
  missedMate: { number: 18, played: "Bg4+" },
  theyMissedMate: { number: 24, played: "Bxg4+" },
  missedPiece: { number: 10, played: "Bc4", piece: "r", by: "q" },
  theyMissedPiece: { number: 14, played: "Bd2", piece: "q", by: "b" },
  clockRanOutAhead: { material: 6, seconds: 1.6 },
  closeWin: { seconds: 7 },
  closeLoss: { seconds: 1 },
  resignedWithTime: { left: 46, initial: 60 },
  lostWithTime: { left: 190, initial: 180 },
  hugeThink: { seconds: 68, number: 21, share: "third" },
  longThink: { seconds: 193, number: 22 },
  theyThoughtThenLost: { seconds: 193, number: 31 },
  whatWon: { moves: 37, yourClock: 80, theirClock: 48 },
  whereTurned: { moves: 37 },
  couldWin: { moves: 41, yourClock: 9, theirClock: 0.4 },
};

async function loadIn(language) {
  vi.resetModules();
  vi.stubGlobal("chrome", { i18n: createI18n(language) });
  return (await import("@/postgame/describe-hook.js")).describeHook;
}

describe.each(LANGUAGES)("in %s", (language) => {
  test("describes every kind of card", async () => {
    const describeHook = await loadIn(language);

    const cards = Object.entries(EXAMPLES).map(([kind, hook]) => {
      const { title, text, button } = describeHook({ kind, ...hook });
      return `${kind}\n  ${title}\n  ${text}\n  [${button}]`;
    });

    expect(cards.join("\n")).not.toMatch(/undefined|NaN|null|\$/);
    expect(cards.join("\n")).toMatchSnapshot();
  });

  test("never says that a player had more time left than the clock shows", async () => {
    const describeHook = await loadIn(language);
    const describe = (kind, seconds) => Object.values(describeHook({ kind, seconds, material: 3 })).join(" ");

    for (const kind of ["clockRanOutAhead", "closeWin", "closeLoss"]) {
      expect(describe(kind, 1.9)).toEqual(describe(kind, 1));
      expect(describe(kind, 2)).not.toEqual(describe(kind, 1));
      expect(describe(kind, 0.4)).toMatch(/less than a second|меньше секунды/i);
    }
  });

  test.each(["n", "b", "r", "q"])("names a missed %s, taken by any piece", async (piece) => {
    const describeHook = await loadIn(language);

    for (const by of "pnbrqk") {
      for (const kind of ["missedPiece", "theyMissedPiece"]) {
        expect(describeHook({ kind, piece, by, number: 5, played: "a3" }).text).toMatch(/a3\.$/);
      }
    }
  });
});
