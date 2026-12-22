import { readFileSync } from "node:fs";
import path from "node:path";
import { Chess } from "chess.js";
import { analyseGame } from "@insights/analysis.js";
import { LANGUAGES as SITE_LANGUAGES } from "@site/text/index.js";
import { chooseCard } from "@/offscreen/choose-card.js";
import { LANGUAGES } from "../../chrome-messages.js";
import { listHeadlines } from "../../headlines.js";
import { readAnswers, readGames, toGame } from "../../../../../insights/tests/support/games.js";
import { createRecordedEngine } from "../../../../../insights/tests/support/recorded-engine.js";

const CLEARLY_BETTER = 15;
const answers = readAnswers();
let analysed;

beforeAll(async () => {
  analysed = await Promise.all(
    readGames()
      .filter(({ recorded, moves }) => recorded && moves.split(" ").length >= 10)
      .map(async (data) => {
        const game = toGame(data);
        return {
          game,
          analysis: await analyseGame(game, createRecordedEngine(game, answers[data.id]), { onlyTheStory: true }),
        };
      }),
  );
}, 60_000);

const describeHookCard = ({ kind }) => `(${kind})`;

test.each(LANGUAGES)("finds something to say about every game in %s", (language) => {
  const cards = analysed.map(({ game, analysis }) => {
    const { words, hook } = chooseCard(game, analysis, language);
    return `${game.id} ${words ? `${words.title}\n  ${words.text}\n  [${words.button}]` : describeHookCard(hook)}`;
  });

  expect(cards.join("\n")).not.toMatch(/undefined|NaN|null|\{|\}/);
  expect(cards.join("\n")).toMatchSnapshot();
});

test("only says that a piece was missed when the engine agrees", () => {
  const shown = analysed
    .map(({ game, analysis }) => ({ analysis, hook: chooseCard(game, analysis, "en").hook }))
    .filter(({ hook }) => ["missedPiece", "theyMissedPiece"].includes(hook?.kind));

  expect(shown.length).toBeGreaterThan(3);
  for (const { hook, analysis } of shown) {
    const change = hook.chance - analysis.chances[hook.ply + 1];
    expect(hook.kind === "missedPiece" ? change : -change).toBeGreaterThanOrEqual(CLEARLY_BETTER);
  }
});

test("points at a piece that's really there", () => {
  for (const { game, analysis } of analysed) {
    const { position, arrow } = chooseCard(game, analysis, "en");
    if (arrow) expect(new Chess(position).get(arrow.uci.slice(0, 2))).toBeTruthy();
  }
});

test("links to the move that the card is about", () => {
  for (const { game, analysis } of analysed) {
    const { address, hook } = chooseCard(game, analysis, "en");
    expect(address.endsWith("&from=card")).toBe(Boolean(hook));
  }
});

test("the e2e tests measure the headlines that the website has now", () => {
  const measured = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../e2e/data/headlines.json"), "utf8"));

  for (const code of LANGUAGES) {
    expect(measured[code]).toEqual(listHeadlines(code, SITE_LANGUAGES[code]));
  }
});
