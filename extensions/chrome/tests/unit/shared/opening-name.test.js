import { vi } from "vitest";
import { familyKey, parseOpeningName, shortenVariationName } from "@/shared/opening-name.js";
import russianFamilies from "@/shared/opening-families/ru.json";
import { createI18n } from "../../chrome-messages.js";

test.each([
  ["Queens Pawn Opening Accelerated London System", "London System", "Accelerated"],
  ["Queens Pawn Opening Accelerated London System 2...Nf6 3.e3", "London System", "Accelerated"],
  ["London System", "London System", null],
  ["Closed Sicilian Defense", "Sicilian Defense", "Closed"],
  ["Closed Sicilian Defense Traditional Variation 3.g3 g6", "Sicilian Defense", "Closed"],
  ["Closed Sicilian Defense Grand Prix Attack 3...e6 4.Nf3", "Sicilian Defense", "Grand Prix Attack"],
  ["Closed Sicilian Defense Grand Prix Variation", "Sicilian Defense", "Grand Prix Attack"],
  ["Alapin Sicilian Defense 2...d5 3.exd5", "Sicilian Defense", "Alapin"],
  ["Giuoco Piano Game", "Italian Game", "Giuoco Piano"],
  ["Giuoco Piano Game Center Attack 5...exd4 6.cxd4", "Italian Game", "Giuoco Piano"],
  ["Giuoco Piano Game Giuoco Pianissimo Variation", "Italian Game", "Giuoco Pianissimo"],
  ["Giuoco Piano Game Evans Accepted McDonnell Defense 6.d4", "Italian Game", "Evans Gambit"],
  ["Italian Game Two Knights Defense", "Italian Game", "Two Knights Defense"],
  ["Kings Pawn Opening Kings Knight Latvian Gambit Accepted", "Latvian Gambit Accepted", null],
  ["Kings Pawn Opening Kings Knight Gunderam Defense", "Gunderam Defense", null],
  ["Kings Pawn Opening Kings Knight Elephant Gambit 3.Nxe5 Bd6", "Elephant Gambit", null],
  ["Kings Pawn Opening Kings Knight Elephant Paulsen Countergambit 4.Qe2", "Elephant Gambit", "Paulsen Countergambit"],
  ["Nimzowitsch Defense Declined", "Nimzowitsch Defense", null],
  ["Nimzowitsch Defense Declined Williams Variation 3.Nc3", "Nimzowitsch Defense", "Williams"],
  ["Old Benoni Defense Franco Benoni Defense", "Benoni Defense", "Old Benoni"],
  ["Benoni Defense Modern Variation", "Benoni Defense", "Modern"],
  ["Van t Kruijs Opening 1...e5", "Van't Kruijs Opening", null],
  ["Blackmar Blackmar Diemer Gambit", "Blackmar-Diemer Gambit", null],
  ["Queens Pawn Opening Chigorin Variation", "Queen's Pawn Opening", "Chigorin"],
  ["Queens Pawn Opening 1...d6 2.Bf4", "Queen's Pawn Opening", null],
  ["Kings Pawn Opening Kings Gambit Accepted", "King's Gambit Accepted", null],
  ["Trompowsky Attack Classical Defense", "Trompowsky Attack", "Classical Defense"],
  ["Queens Gambit Accepted Central Variation", "Queen's Gambit Accepted", "Central"],
  ["Queens Gambit Accepted Central Variation Greco Variation", "Queen's Gambit Accepted", "Central"],
  ["Queens Gambit Declined", "Queen's Gambit Declined", null],
  ["Sicilian Defense Open Dragon Variation 6.Be3", "Sicilian Defense", "Open Dragon"],
  ["Sicilian Defense Closed", "Sicilian Defense", "Closed"],
  ["Indian Game 2.Bf4 g6 3.e3 Bg7", "Indian Game", null],
  ["Old Benoni Defense...3.c4 d6 4.e4 g6 5.Nc3", "Benoni Defense", "Old Benoni"],
  ["Reti Opening Queens Gambit Invitation...3.Bg2 Nf6 4.O O d5", "Reti Opening", "Queen's Gambit Invitation"],
  ["Modern Defense with 1 e4", "Modern Defense", null],
  ["Modern Defense with 1 e4...3.Nf3 c6 4.Bd3 d5", "Modern Defense", null],
  ["King's Gambit Accepted", "King's Gambit Accepted", null],
  ["Caro-Kann Defense", "Caro-Kann Defense", null],
  ["Ruy Lopez", "Ruy Lopez", null],
  ["", "Unknown opening", null],
  ["Caro Kann Defense Advance Variation", "Caro-Kann Defense", "Advance"],
  ["Nimzo Indian Defense", "Nimzo-Indian Defense", null],
  ["Nimzowitsch Larsen Attack", "Nimzowitsch-Larsen Attack", null],
  ["Semi Slav Defense", "Semi-Slav Defense", null],
  ["English Opening Anglo Indian Defense", "English Opening", "Anglo-Indian Defense"],
  ["Owens Defense", "Owen's Defense", null],
  ["Birds Opening Froms Gambit", "Bird's Opening", "From's Gambit"],
  ["Four Knights Game Double Spanish Variation", "Four Knights Game", "Double Spanish"],
])("splits %s into %s and %s", (name, family, line) => {
  expect(parseOpeningName(name)).toEqual({ family, line });
});

test.each([
  ["Alapin Variation", "Alapin"],
  ["Accelerated London System", "Accelerated London System"],
  ["Giuoco Pianissimo, Normal", "Giuoco Pianissimo"],
  ["Delayed Alapin Variation, with e6", "Delayed Alapin"],
  ["Najdorf Variation, English Attack", "Najdorf"],
  ["Mikenas Defense", "Mikenas Defense"],
])("shortens the variation %s to %s", (name, short) => {
  expect(shortenVariationName(name)).toEqual(short);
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
    ["Queens Pawn Opening Accelerated London System", "Лондонская система", "Accelerated"],
    ["Closed Sicilian Defense", "Сицилианская защита", "Closed"],
    ["Giuoco Piano Game", "Итальянская партия", "Giuoco Piano"],
    ["Pterodactyl Defense", "Pterodactyl Defense", null],
    ["Undefined", "Неизвестный дебют", null],
  ])("names %s as %s and %s", (name, family, line) => {
    expect(openingName.parseOpeningName(name)).toEqual({ family, line });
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
