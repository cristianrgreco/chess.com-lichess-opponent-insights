import { locale, t } from "@/shared/i18n.js";
import russianFamilies from "@/shared/opening-families/ru.json";

const FAMILY_WORDS = "Opening|Game|Defense|Attack|System|Countergambit|Counterattack|Gambit";
const FAMILY_PATTERN = new RegExp(
  `^(.*?\\b(?:${FAMILY_WORDS})(?: (?:Accepted|Declined))?) (?!(?:Accepted|Declined)$)(.+)$`,
);
const CATCH_ALL_FAMILY_PATTERN = /^(?:Queens|Kings) Pawn (?:Opening|Game)$/;
const NAMED_LINE_PATTERN = new RegExp(`(?:${FAMILY_WORDS}|Accepted|Declined)$`);
const MOVES_PATTERN = /(?: with)?(?: \d|\.\.\.).*$/;
const OWNERS = /\b(Alekhine|Anderssen|Bird|Bishop|From|King|Owen|Petrov|Queen)s\b/g;
const PREFIXES = /\b(Anglo|Anti|Bogo|Neo|Nimzo|Pseudo|Semi) (?=[A-Z])/g;
const SHARED_NAMES = /\b(Blackmar|Caro|Nimzowitsch|Richter) (Diemer|Kann|Larsen|Veresov)\b/g;
const CHESSCOM_NAMES = [
  [/^Closed Sicilian Defense Grand Prix.*/, "Sicilian Defense Grand Prix Attack"],
  [/^(Closed|Alapin) Sicilian Defense.*/, "Sicilian Defense $1 Variation"],
  [/^Giuoco Piano Game Evans.*/, "Italian Game Evans Gambit"],
  [/^Giuoco Piano Game.*\bGiuoco Pianissimo\b.*/, "Italian Game Giuoco Pianissimo Variation"],
  [/^Giuoco Piano Game.*/, "Italian Game Giuoco Piano Variation"],
  [/^Nimzowitsch Defense Declined/, "Nimzowitsch Defense"],
  [/^Old Benoni Defense.*/, "Benoni Defense Old Benoni Variation"],
  [/^Queens Pawn Opening Accelerated London.*/, "London System Accelerated Variation"],
  [/^Kings Pawn Opening Kings Knight Elephant Paulsen Countergambit/, "Elephant Gambit Paulsen Countergambit"],
  [/^Kings Pawn Opening Kings Knight (Elephant|Gunderam|Latvian) /, "Kings Pawn Opening $1 "],
  [/\bBlackmar Blackmar\b/, "Blackmar"],
  [/\bVan t Kruijs\b/, "Van't Kruijs"],
];
const UNNAMED = new Set(["", "Undefined"]);
export const UNKNOWN_OPENING = t("unknownOpening");

export const familyKey = (family) =>
  family
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

const translatedFamilies = new Map(
  Object.entries({ ru: russianFamilies }[locale] ?? {}).map(([english, translated]) => [
    familyKey(english),
    translated,
  ]),
);

export function shortenVariationName(name) {
  return name.split(", ")[0].replace(/ Variations?$/, "");
}

export function parseOpeningName(name) {
  if (UNNAMED.has(name ?? "")) {
    return { family: UNKNOWN_OPENING, line: null };
  }
  const { family, line } = splitOpeningName(sayAsLichess(name));
  return { family: translatedFamilies.get(familyKey(family)) ?? punctuate(family), line: line && punctuate(line) };
}

const punctuate = (name) => name.replace(OWNERS, "$1's").replace(PREFIXES, "$1-").replace(SHARED_NAMES, "$1-$2");

const sayAsLichess = (name) => CHESSCOM_NAMES.reduce((said, [pattern, to]) => said.replace(pattern, to), name);

function splitOpeningName(name) {
  const nameWithoutMoves = name.replace(MOVES_PATTERN, "");
  const [, family, rest] = nameWithoutMoves.match(FAMILY_PATTERN) ?? [null, nameWithoutMoves, ""];
  const [line] = rest.split(" Variation");
  if (!line) {
    return { family, line: null };
  }
  return CATCH_ALL_FAMILY_PATTERN.test(family) && NAMED_LINE_PATTERN.test(line)
    ? { family: line, line: null }
    : { family, line };
}
