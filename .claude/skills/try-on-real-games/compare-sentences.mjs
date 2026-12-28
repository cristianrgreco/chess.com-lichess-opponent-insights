import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const fileOf = (folder, name) => path.join(folder, `sentences-${name}.json`);
const readKept = (folder, name) => JSON.parse(readFileSync(fileOf(folder, name), "utf8"));

export const isKept = (folder, name) => existsSync(fileOf(folder, name));

export function keepSentences(folder, name, answers) {
  const kept = Object.fromEntries(answers.map(({ link, sentences }) => [link, sentences]));
  writeFileSync(fileOf(folder, name), JSON.stringify(kept, null, 2));
}

export function compareSentences(folder, name, answers) {
  const before = readKept(folder, name);
  const known = answers.filter(({ link }) => before[link]);
  const changed = known
    .map(({ link, sentences }) => ({
      link,
      gone: before[link].filter((sentence) => !sentences.includes(sentence)),
      added: sentences.filter((sentence) => !before[link].includes(sentence)),
    }))
    .filter(({ gone, added }) => gone.length + added.length > 0);

  console.log(`\nChanged since "${name}": ${changed.length} of ${known.length} games`);
  for (const { link, gone, added } of changed) {
    console.log(`\n${link}`);
    for (const sentence of gone) console.log(`  - ${sentence}`);
    for (const sentence of added) console.log(`  + ${sentence}`);
  }
}
