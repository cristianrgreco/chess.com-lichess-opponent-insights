import { cleanup, fireEvent } from "@testing-library/react";
import { Chess } from "chess.js";
import { act } from "react";
import { toUci } from "@insights/board.js";
import { createBrowserEngine } from "@/engine/browser-engine.js";
import { verdictOf } from "@/game/played-move.js";
import { GameView } from "@/pages/game/GameView.jsx";
import { analyseRecorded, readableGames, recordedEngine } from "../../../insights/tests/support/recorded-analysis.js";
import { renderInEnglish } from "../../../site/tests/unit/support/render-in-english.jsx";

vi.mock("@/engine/browser-engine.js", () => ({ createBrowserEngine: vi.fn() }));
vi.mock("@/usage/usage.js", async (original) => ({
  ...(await original()),
  countUse: vi.fn(),
  reportError: vi.fn(),
}));

const [PART, PARTS] = process.env.PART.split("/").map(Number);
const MOST_TRIES = Number(process.env.TRIES ?? 2);
const INVENTED_MOVES = 6;
const HIGHEST_SCORE = 700;
const WAY_BACK = /^Back to/;
const PLACE = /^(After|Start)/;

function numberFrom(text) {
  let number = 2166136261;
  for (const letter of text) number = Math.imul(number ^ letter.charCodeAt(0), 16777619);
  return number >>> 0;
}

function inventAnswer(fen) {
  const chess = new Chess(fen);
  const pv = [];
  while (pv.length < INVENTED_MOVES && !chess.isGameOver()) {
    const moves = chess.moves({ verbose: true });
    const captures = moves.filter(({ captured }) => captured);
    const number = numberFrom(chess.fen());
    const choice = captures.length > 0 && number % 3 > 0 ? captures : moves;
    const move = choice[number % choice.length];
    pv.push(toUci(move));
    chess.move(move);
  }
  return {
    cp: (numberFrom(fen) % (2 * HIGHEST_SCORE)) - HIGHEST_SCORE,
    mate: null,
    pv,
  };
}

const card = () => document.querySelector(".card");
const textOf = (element) => element.textContent.replaceAll("\u2060", "");
const buttons = () => [...card().querySelectorAll("button")].filter((button) => !button.closest("[hidden]"));
const labelled = (tag, label) =>
  [...document.querySelectorAll(tag)].find((element) => label.test(element.getAttribute("aria-label") ?? ""));
const isWayBack = (button) => WAY_BACK.test(textOf(button));
const place = () => labelled("[role=group]", PLACE).getAttribute("aria-label");
const wordsShown = () => {
  const copy = card().cloneNode(true);
  for (const part of copy.querySelectorAll("[hidden]")) part.remove();
  return textOf(copy);
};
const shown = () => ({
  place: place(),
  words: wordsShown(),
  buttons: buttons().map(textOf),
});
const placeAndButtons = () => {
  const { place, buttons } = shown();
  return { place, buttons };
};
const withoutTheWayBack = () => {
  const way = buttons().find(isWayBack);
  const { words, buttons: names, ...rest } = shown();
  return {
    ...rest,
    words: way ? words.replace(textOf(way), "") : words,
    buttons: names.filter((name) => !WAY_BACK.test(name)),
  };
};

const press = (button) => act(async () => fireEvent.click(button));
const pressSquare = (square) => press(labelled("button", new RegExp(`^${square}\\b`)));
const pressOnCard = (name) => press(buttons().find((button) => textOf(button) === name));
const stepTo = (position) =>
  act(async () =>
    fireEvent.change(document.querySelector(".chances__slider"), {
      target: { value: position },
    }),
  );

async function openGame({ game, analysis, slip }) {
  cleanup();
  localStorage.clear();
  const recorded = recordedEngine(game);
  const evaluate = (fen, nodes) => recorded.evaluate(fen, nodes).catch(() => inventAnswer(fen));
  createBrowserEngine.mockReturnValue({ evaluate, stop: () => {} });
  const moments = analysis.moments.filter(({ ply, isTurn }) => isTurn || ply !== slip);
  await act(async () => renderInEnglish(<GameView game={game} analysis={{ ...analysis, moments }} line={null} />));
}

async function tryFrom(side, { at, move, ...opened }) {
  await openGame(opened);
  await stepTo(side === "before" ? at : at + 1);
  const start = placeAndButtons();
  const played = opened.game.moves[at].uci;
  const isMoved = side === "after" && played.startsWith(move.from);
  await pressSquare(isMoved ? played.slice(2, 4) : move.from);
  await pressSquare(move.to);
  return start;
}

async function everythingAfter(side, tried) {
  const start = { card: await tryFrom(side, tried) };
  const answer = withoutTheWayBack();
  const way = buttons().find(isWayBack);
  if (way) await press(way);
  const back = way ? { card: placeAndButtons() } : null;
  const cards = { card: answer };
  for (const name of answer.buttons) {
    await tryFrom(side, tried);
    await pressOnCard(name);
    cards[`"${name}"`] = withoutTheWayBack();
  }
  return { cards, start, back };
}

function differences(name, one, other) {
  return Object.keys({ ...one, ...other })
    .filter((card) => JSON.stringify(one[card]) !== JSON.stringify(other[card]))
    .map((card) => `${name}, ${card}:\n${JSON.stringify(one[card])}\n${JSON.stringify(other[card])}`);
}

function slipsIn({ moves }, { chances }) {
  return moves.flatMap(({ mine }, ply) =>
    verdictOf({ mine, before: chances[ply], after: chances[ply + 1] }) === "slip" ? [ply] : [],
  );
}

function movesToTry({ id, positions, moves }, at) {
  const possible = new Chess(positions[at]).moves({ verbose: true }).filter(({ promotion }) => !promotion);
  const played = possible.find(({ san }) => san === moves[at].san);
  const other = possible.filter((move) => move !== played && !(move.piece === "r" && /^O-O/.test(moves[at].san)));
  return [played, other[numberFrom(`${id} ${at}`) % other.length]].filter(Boolean);
}

function triesIn(game, analysis) {
  const tries = slipsIn(game, analysis).flatMap((slip) => {
    const at = game.moves[slip].mine ? slip : slip + 1;
    return game.moves[at] ? movesToTry(game, at).map((move) => ({ game, analysis, slip, at, move })) : [];
  });
  const order = ({ at, move }) => numberFrom(`${move.san} ${game.id} ${at}`);
  return tries.toSorted((a, b) => order(a) - order(b)).slice(0, MOST_TRIES);
}

const games = readableGames().filter((_, i) => i % PARTS === PART);

test.each(games.map(({ id }) => id))("%s gives a move the same card from both sides of a slip", async (id) => {
  const { game, analysis } = await analyseRecorded(id);
  const tries = triesIn(game, analysis);
  const problems = [];
  for (const tried of tries) {
    const before = await everythingAfter("before", tried);
    const after = await everythingAfter("after", tried);
    const name = `Move ${Math.floor(tried.at / 2) + 1}, ${tried.move.san} for ${game.moves[tried.at].san}`;
    problems.push(
      ...differences(`${name}, tried from before it and from after it`, before.cards, after.cards),
      ...[before, after].flatMap(({ start, back }) => (back ? differences(`${name}, and back`, start, back) : [])),
    );
  }
  console.log(`${tries.length} tries`);
  expect(problems.join("\n\n")).toBe("");
});
