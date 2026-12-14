const FAMILY_WORDS = "Opening|Game|Defense|Attack|System|Countergambit|Counterattack|Gambit";
const FAMILY_PATTERN = new RegExp(
  `^(.*?\\b(?:${FAMILY_WORDS})(?: (?:Accepted|Declined))?) (?!(?:Accepted|Declined)$)(.+)$`,
);
const CATCH_ALL_FAMILY_PATTERN = /^(?:Queens|Kings) Pawn (?:Opening|Game)$/;
const NAMED_LINE_PATTERN = new RegExp(`(?:${FAMILY_WORDS}|Accepted|Declined)$`);
const FIRST_MOVE_PATTERN = /(?:^| )(?:\d|\.\.\.)/;

export function parseOpeningName(name) {
  if (!name) {
    return { family: "Unknown opening", line: null };
  }
  const [, family, rest] = name.match(FAMILY_PATTERN) ?? [null, name, ""];
  const line = rest.split(FIRST_MOVE_PATTERN)[0].split(" Variation")[0];
  if (!line) {
    return { family, line: null };
  }
  return CATCH_ALL_FAMILY_PATTERN.test(family) && NAMED_LINE_PATTERN.test(line)
    ? { family: line, line: null }
    : { family, line };
}
