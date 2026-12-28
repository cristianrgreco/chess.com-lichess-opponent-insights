import { keepWhole } from "@site/text/index.js";

const PLACEHOLDER = /\{(\w+)(?::\w+)?\}/g;
const EXAMPLES = { en: { movesCount: "22 moves", piece: "knight" }, ru: { movesCount: "22 хода", piece: "слона" } };

export const listHeadlines = (code, { messages }) =>
  Object.entries(messages)
    .filter(([key]) => key.startsWith("headline_"))
    .map(([, message]) => keepWhole(message.replace(PLACEHOLDER, (_, name) => EXAMPLES[code][name] ?? "58")));
