import { shuffle } from "./find-players.mjs";

const BANDS = [0, 800, 1200, 1600, 2000];
const EXAMPLES = 4;
const MOST_PROBLEMS = 5;

const bandOf = (rating) => BANDS.findLast((lowest) => rating >= lowest);
const nameBand = (lowest) => {
  const next = BANDS[BANDS.indexOf(lowest) + 1];
  return next ? `${lowest}-${next - 1}` : `${lowest}+`;
};
const share = (count, total) => (total === 0 ? "-" : `${Math.round((100 * count) / total)}%`);
const wrongOf = ({ wrong }) => [wrong ?? []].flat();

export function report({ answers, problems, players, requests }) {
  const groups = [
    ["all", () => true],
    ["Chess.com", ({ site }) => site === "chesscom"],
    ["Lichess", ({ site }) => site === "lichess"],
    ...BANDS.map((lowest) => [nameBand(lowest), ({ rating }) => bandOf(rating) === lowest]),
  ].map(([name, isIn]) => ({ name, inside: answers.filter(isIn) }));
  const labels = [...Map.groupBy(answers, ({ says }) => says)]
    .toSorted((a, b) => b[1].length - a[1].length)
    .map(([label]) => label);
  const isDealt = answers.some(({ byLuck }) => byLuck);

  console.log(`${answers.length} answers from ${players.length} players, with ${requests} new requests.\n`);
  const row = (label, count) =>
    Object.fromEntries([
      ...groups.map(({ name, inside }) => [name, share(inside.filter(count).length, inside.length)]),
      ...(isDealt ? [["by luck", shareByLuck(answers, label)]] : []),
    ]);
  console.table({
    answers: Object.fromEntries(groups.map(({ name, inside }) => [name, inside.length])),
    ...Object.fromEntries(labels.map((label) => [label ?? "(nothing)", row(label, ({ says }) => says === label)])),
  });

  const wrong = answers.filter((answer) => wrongOf(answer).length > 0);
  console.log(`\nFailed a check: ${wrong.length} of ${answers.length}`);
  for (const answer of wrong) console.log(`  ${wrongOf(answer).join("; ")}\n    ${answer.link}`);

  for (const label of labels.filter((name) => name !== null)) {
    console.log(`\n${label}`);
    const examples = shuffle(answers.filter(({ says }) => says === label)).slice(0, EXAMPLES);
    for (const { detail, link, rating } of examples) console.log(`  ${detail ?? ""}\n    ${rating}, ${link}`);
  }

  if (problems.length > 0) console.log(`\n${problems.length} problems, such as:`);
  for (const problem of problems.slice(0, MOST_PROBLEMS)) console.log(`  ${problem}`);
}

function shareByLuck(answers, label) {
  const dealt = answers.flatMap(({ byLuck }) => byLuck);
  return share(dealt.filter((says) => says === label).length, dealt.length);
}
