import { locale, t } from "@/shared/i18n.js";
import russianFamilies from "@/shared/opening-families/ru.json";

const FAMILY_WORDS = "Opening|Game|Defense|Attack|System|Countergambit|Counterattack|Gambit";
const FAMILY_PATTERN = new RegExp(
  `^(.*?\\b(?:${FAMILY_WORDS})(?: (?:Accepted|Declined))?) (?!(?:Accepted|Declined)$)(.+)$`,
);
const CATCH_ALL_FAMILY_PATTERN = /^(?:Queens|Kings) Pawn (?:Opening|Game)$/;
const NAMED_LINE_PATTERN = new RegExp(`(?:${FAMILY_WORDS}|Accepted|Declined)$`);
const MOVES_PATTERN = /(?: with)?(?: \d|\.\.\.).*$/;
const GENERIC_ENDING = / (?:Defense|Opening|Game|защита|партия|начало)$/;
const UNNAMED = new Set(["", "Undefined"]);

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

export function shortenOpeningName({ family, line }) {
  return line ? `${family.replace(GENERIC_ENDING, "")}, ${line}` : family;
}

export function parseOpeningName(name) {
  if (UNNAMED.has(name ?? "")) {
    return { family: t("unknownOpening"), line: null };
  }
  const { family, line } = splitOpeningName(name);
  return { family: translatedFamilies.get(familyKey(family)) ?? family, line };
}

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
