import { describe, expect, it } from "vitest";
import { winningChance } from "../src/chances.js";

describe("winningChance", () => {
  it.each([1, 7, 30])("leaves a chance when there's a forced mate in %i, because players miss them", (mate) => {
    expect(winningChance({ cp: null, mate: -mate })).toBe(winningChance({ cp: -1000 }));
    expect(winningChance({ cp: null, mate })).toBe(winningChance({ cp: 1000 }));
  });

  it("never says that a game still being played is lost or won", () => {
    expect(Math.round(winningChance({ cp: null, mate: -7 }))).toBe(2);
    expect(Math.round(winningChance({ cp: null, mate: 7 }))).toBe(98);
  });

  it("leaves no chance after checkmate", () => {
    expect(winningChance({ isCheckmate: true })).toBe(0);
  });
});
