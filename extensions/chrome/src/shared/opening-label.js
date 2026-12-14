const FAMILY_WORDS = "Opening|Game|Defense|Attack|System|Countergambit|Counterattack|Gambit";
const FAMILY_PATTERN = new RegExp(
  `^(.*?\\b(?:${FAMILY_WORDS})(?: (?:Accepted|Declined))?) (?!(?:Accepted|Declined)$)(.+)$`,
);
const STANDS_ALONE_PATTERN = new RegExp(`(?:${FAMILY_WORDS}|Accepted|Declined)$`);
const FIRST_MOVE_PATTERN = /(?:^| )(?:\d|\.\.\.)/;

export function openingLabel(name) {
  if (!name) {
    return "Unknown opening";
  }
  const [, family, rest] = name.match(FAMILY_PATTERN) ?? [null, name, ""];
  const line = rest.split(FIRST_MOVE_PATTERN)[0];
  if (!line) {
    return family;
  }
  return STANDS_ALONE_PATTERN.test(line) ? line : `${family}: ${line.split(" Variation")[0]}`;
}
