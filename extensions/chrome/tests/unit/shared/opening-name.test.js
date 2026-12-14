import { parseOpeningName } from "@/shared/opening-name.js";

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
  ["King's Gambit Accepted", "King's Gambit Accepted", null],
  ["Caro-Kann Defense", "Caro-Kann Defense", null],
  ["Ruy Lopez", "Ruy Lopez", null],
  ["", "Unknown opening", null],
])("splits %s into %s and %s", (name, family, line) => {
  expect(parseOpeningName(name)).toEqual({ family, line });
});
