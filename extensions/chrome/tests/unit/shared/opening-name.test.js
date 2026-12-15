import { vi } from "vitest";
import { familyKey, parseOpeningName, shortenOpeningName } from "@/shared/opening-name.js";
import russianFamilies from "@/shared/opening-families/ru.json";
import { createI18n } from "../../chrome-messages.js";

test.each([
  ["Queens Pawn Opening Accelerated London System", "Accelerated London System", null],
  ["Queens Pawn Opening Accelerated London System 2...Nf6 3.e3", "Accelerated London System", null],
  ["Queens Pawn Opening Chigorin Variation", "Queens Pawn Opening", "Chigorin"],
  ["Queens Pawn Opening 1...d6 2.Bf4", "Queens Pawn Opening", null],
  ["Kings Pawn Opening Kings Gambit Accepted", "Kings Gambit Accepted", null],
  ["Trompowsky Attack Classical Defense", "Trompowsky Attack", "Classical Defense"],
  ["Queens Gambit Accepted Central Variation", "Queens Gambit Accepted", "Central"],
  ["Queens Gambit Accepted Central Variation Greco Variation", "Queens Gambit Accepted", "Central"],
  ["Queens Gambit Declined", "Queens Gambit Declined", null],
  ["Sicilian Defense Open Dragon Variation 6.Be3", "Sicilian Defense", "Open Dragon"],
  ["Sicilian Defense Closed", "Sicilian Defense", "Closed"],
  ["Indian Game 2.Bf4 g6 3.e3 Bg7", "Indian Game", null],
  ["Old Benoni Defense...3.c4 d6 4.e4 g6 5.Nc3", "Old Benoni Defense", null],
  ["Reti Opening Queens Gambit Invitation...3.Bg2 Nf6 4.O O d5", "Reti Opening", "Queens Gambit Invitation"],
  ["Modern Defense with 1 e4", "Modern Defense", null],
  ["Modern Defense with 1 e4...3.Nf3 c6 4.Bd3 d5", "Modern Defense", null],
  ["King's Gambit Accepted", "King's Gambit Accepted", null],
  ["Caro-Kann Defense", "Caro-Kann Defense", null],
  ["Ruy Lopez", "Ruy Lopez", null],
  ["", "Unknown opening", null],
])("splits %s into %s and %s", (name, family, line) => {
  expect(parseOpeningName(name)).toEqual({ family, line });
});

test.each([
  [{ family: "Sicilian Defense", line: null }, "Sicilian Defense"],
  [{ family: "Sicilian Defense", line: "Kan Modern" }, "Sicilian, Kan Modern"],
  [{ family: "Italian Game", line: "Two Knights" }, "Italian, Two Knights"],
  [{ family: "Queens Gambit Accepted", line: "Central" }, "Queens Gambit Accepted, Central"],
  [{ family: "Kings Indian Attack", line: "Double Fianchetto" }, "Kings Indian Attack, Double Fianchetto"],
])("shortens %j to %s", (opening, name) => {
  expect(shortenOpeningName(opening)).toEqual(name);
});

test("names unnamed Chess.com openings as unknown", () => {
  expect(parseOpeningName("Undefined")).toEqual({ family: "Unknown opening", line: null });
});

test("keeps English names in English", () => {
  expect(parseOpeningName("Sicilian Defense Najdorf Variation")).toEqual({
    family: "Sicilian Defense",
    line: "Najdorf",
  });
});

describe("in Russian", () => {
  let openingName;

  beforeAll(async () => {
    vi.resetModules();
    vi.stubGlobal("chrome", { i18n: createI18n("ru") });
    openingName = await import("@/shared/opening-name.js");
  });

  afterAll(() => {
    vi.stubGlobal("chrome", { i18n: createI18n("en") });
  });

  test.each([
    ["Sicilian Defense Najdorf Variation 6.Be3", "Сицилианская защита", "Najdorf"],
    ["Kings Gambit Accepted", "Принятый королевский гамбит", null],
    ["King's Gambit Accepted", "Принятый королевский гамбит", null],
    ["Caro Kann Defense Advance Variation", "Защита Каро-Канн", "Advance"],
    ["Caro-Kann Defense", "Защита Каро-Канн", null],
    ["Grunfeld Defense", "Защита Грюнфельда", null],
    ["Grünfeld Defense", "Защита Грюнфельда", null],
    ["Van t Kruijs Opening", "Дебют ван Круйса", null],
    ["Van't Kruijs Opening", "Дебют ван Круйса", null],
    ["Queens Pawn Opening Accelerated London System", "Accelerated London System", null],
    ["Pterodactyl Defense", "Pterodactyl Defense", null],
    ["Undefined", "Неизвестный дебют", null],
  ])("names %s as %s and %s", (name, family, line) => {
    expect(openingName.parseOpeningName(name)).toEqual({ family, line });
  });

  test.each([
    [{ family: "Сицилианская защита", line: "Najdorf" }, "Сицилианская, Najdorf"],
    [{ family: "Английское начало", line: "Kings English" }, "Английское, Kings English"],
    [{ family: "Защита Каро-Канн", line: "Advance" }, "Защита Каро-Канн, Advance"],
    [{ family: "Ферзевый гамбит", line: "Chigorin" }, "Ферзевый гамбит, Chigorin"],
  ])("shortens %j to %s", (opening, name) => {
    expect(openingName.shortenOpeningName(opening)).toEqual(name);
  });
});

describe.each(Object.entries({ ru: russianFamilies }))("the %s opening families", (_, families) => {
  test.each(Object.keys(families))("include %s as a whole family", (family) => {
    expect(parseOpeningName(family)).toEqual({ family, line: null });
  });

  test("have one translation for each family", () => {
    const translations = new Map();
    for (const [family, translated] of Object.entries(families)) {
      expect(translations.get(familyKey(family)) ?? translated).toEqual(translated);
      translations.set(familyKey(family), translated);
    }
  });
});
