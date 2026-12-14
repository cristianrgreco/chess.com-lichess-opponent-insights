import { t } from "@/shared/i18n.js";

const FAMILY_WORDS = "Opening|Game|Defense|Attack|System|Countergambit|Counterattack|Gambit";
const FAMILY_PATTERN = new RegExp(
  `^(.*?\\b(?:${FAMILY_WORDS})(?: (?:Accepted|Declined))?) (?!(?:Accepted|Declined)$)(.+)$`,
);
const CATCH_ALL_FAMILY_PATTERN = /^(?:Queens|Kings) Pawn (?:Opening|Game)$/;
const NAMED_LINE_PATTERN = new RegExp(`(?:${FAMILY_WORDS}|Accepted|Declined)$`);
const MOVES_PATTERN = /(?: with)?(?: \d|\.\.\.).*$/;

export function shortenOpeningName({ family, line }) {
  return line ? `${family.replace(/ (?:Defense|Opening|Game)$/, "")}, ${line}` : family;
}

export function parseOpeningName(name) {
  if (!name) {
    return { family: t("unknownOpening"), line: null };
  }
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
