import { openingLabel } from "@/shared/opening-label.js";

test.each([
  ["Queens Pawn Opening Accelerated London System", "Accelerated London System"],
  ["Queens Pawn Opening Accelerated London System 2...Nf6 3.e3", "Accelerated London System"],
  ["Queens Pawn Opening Mikenas Defense", "Mikenas Defense"],
  ["Queens Gambit Accepted Central Variation", "Queens Gambit Accepted: Central"],
  ["Queens Gambit Accepted Central Variation Greco Variation", "Queens Gambit Accepted: Central"],
  ["Queens Gambit Declined", "Queens Gambit Declined"],
  ["Sicilian Defense Open Dragon Variation 6.Be3", "Sicilian Defense: Open Dragon"],
  ["Sicilian Defense Closed", "Sicilian Defense: Closed"],
  ["Kings Pawn Opening Kings Gambit Accepted", "Kings Gambit Accepted"],
  ["Indian Game 2.Bf4 g6 3.e3 Bg7", "Indian Game"],
  ["Queens Pawn Opening 1...d6 2.Bf4", "Queens Pawn Opening"],
  ["King's Gambit Accepted", "King's Gambit Accepted"],
  ["Caro-Kann Defense", "Caro-Kann Defense"],
  ["Ruy Lopez", "Ruy Lopez"],
  ["", "Unknown opening"],
])("shortens %s to %s", (name, label) => {
  expect(openingLabel(name)).toEqual(label);
});
