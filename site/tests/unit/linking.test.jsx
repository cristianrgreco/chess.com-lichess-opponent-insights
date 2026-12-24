import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { SHORTEST_GAME } from "@insights/game.js";
import { App } from "@/App.jsx";
import { createText, LANGUAGES } from "@/text/index.js";
import { sendReport } from "@/usage/reports.js";
import { APP_NAME } from "@/usage/contract.js";
import { startCounting } from "@/usage/usage.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

const GUIDE = readFileSync(path.resolve(import.meta.dirname, "../../LINKING.md"), "utf8");
const EXAMPLES = Array.from(
  GUIDE.matchAll(/^- `https:\/\/chessgameinsights\.com(\/\S+)`$/gm),
  ([, address]) => address,
);
const [WHITE, BLACK_IN_RUSSIAN, CHESSCOM] = EXAMPLES;
const EXPORT = "https://lichess.org/game/export/abcd1234?clocks=true";
const ARCHIVES = "https://api.chess.com/pub/player/somebody/games/archives";
const ARCHIVE = "https://api.chess.com/pub/player/somebody/games/2026/12";

const rowsOf = (heading) =>
  GUIDE.split(`| ${heading}`)[1]
    .split("\n\n")[0]
    .split("\n")
    .slice(2)
    .map((row) => row.split("|").map((cell) => cell.trim()))
    .map(([, name, ...cells]) => [name.replaceAll("`", ""), cells.at(-2)]);
const FIELDS = Object.fromEntries(rowsOf("Field"));
const MESSAGES = rowsOf("The page says").map(([message]) => message);

const IMPORTED = {
  id: "abcd1234",
  variant: "standard",
  speed: "correspondence",
  source: "import",
  status: "unknownFinish",
  winner: "white",
  players: { white: { name: "Somebody" }, black: { name: "Stockfish" } },
  moves: "e4 e5 Nf3",
};
const PLAYED = {
  url: "https://www.chess.com/game/live/123456789",
  rules: "chess",
  time_class: "blitz",
  time_control: "180",
  end_time: 1_797_000_000,
  white: { username: "Opponent", rating: 1300, result: "win" },
  black: { username: "Somebody", rating: 1250, result: "resigned" },
  pgn: '[Event "Live Chess"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:59]} 1-0\n',
};
const ANSWERS = { [EXPORT]: IMPORTED, [ARCHIVES]: { archives: [ARCHIVE] }, [ARCHIVE]: { games: [PLAYED] } };

function open(address, answers = {}) {
  const known = { ...ANSWERS, ...answers };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => (known[url] ? Response.json(known[url]) : new Response("", { status: 404 }))),
  );
  window.history.replaceState(null, "", address);
  render(<App />);
}

afterEach(() => vi.unstubAllGlobals());

test("the guide has examples for both sites, with every field", () => {
  const used = new Set(EXAMPLES.flatMap((address) => [...new URL(address, "https://example.com").searchParams.keys()]));

  expect(EXAMPLES).toHaveLength(3);
  expect(new Set(["id", ...used])).toEqual(new Set(Object.keys(FIELDS)));
});

test.each([
  ["a game imported to Lichess", WHITE, "Lichess. You won as White. Lichess has no record of how it ended."],
  [
    "the other side of it, in Russian",
    BLACK_IN_RUSSIAN,
    "Lichess. Вы проиграли, играя за чёрных. На Lichess не записано, как закончилась партия.",
  ],
  ["a Chess.com game", CHESSCOM, "Chess.com, 3+0. You resigned as Black."],
])("the guide's example opens %s", async (_, address, line) => {
  open(address);

  expect(await screen.findByText(line, { exact: false })).toBeVisible();
});

test("an imported game says how it ended when its PGN did", async () => {
  open(WHITE, { [EXPORT]: { ...IMPORTED, status: "resign" } });

  expect(await screen.findByText("Lichess. You won by resignation as White.", { exact: false })).toBeVisible();
});

test.each([["side=White"], ["side=both"], [""]])("a link with %j for a side still opens the game", async (query) => {
  open(`/lichess/abcd1234?lang=en&${query}`);

  expect(await screen.findByText(/You (?:won as White|lost as Black)/)).toBeVisible();
});

test.each([
  ["This game isn’t over yet", WHITE, { [EXPORT]: { ...IMPORTED, status: "started", winner: undefined } }],
  ["This kind of game isn’t supported", WHITE, { [EXPORT]: { ...IMPORTED, variant: "atomic" } }],
  [
    "This kind of game isn’t supported",
    WHITE,
    { [EXPORT]: { ...IMPORTED, initialFen: "8/8/8/8/8/8/8/K6k w - - 0 1" } },
  ],
  ["This kind of game isn’t supported", WHITE, { [EXPORT]: { ...IMPORTED, status: "aborted" } }],
  ["Too short to learn from", WHITE, { [EXPORT]: IMPORTED }],
  ["Player or game not found", WHITE, { [EXPORT]: null }],
  ["Player or game not found", CHESSCOM, { [ARCHIVES]: null }],
  ["Player or game not found", "/chesscom/123456789", {}],
  ["Chess.com hasn’t shared this game yet", CHESSCOM, { [ARCHIVE]: { games: [] } }],
])("the page says %j, as the guide does", async (message, address, answers) => {
  open(address, answers);

  expect(MESSAGES).toContain(message);
  expect(await screen.findByRole("heading", { level: 1, name: message })).toBeVisible();
});

test("every message in the guide is one that the page has", () => {
  const { t } = createText("en");
  const problems = ["unfinished", "unsupported", "tooShort", "notFound", "notPublished", "busy", "noAnswer"];

  expect(new Set(MESSAGES)).toEqual(new Set(problems.map((problem) => t(`problem_${problem}`))));
  expect(GUIDE).toContain(`at least ${SHORTEST_GAME} moves counting both sides`);
});

test("the guide lists the languages that the website has", () => {
  const listed = FIELDS.lang.split(".")[0].match(/`(\w+)`/g);

  expect(listed).toEqual(Object.keys(LANGUAGES).map((code) => `\`${code}\``));
});

test.each([
  ["your-app", true],
  ["ab", true],
  ["a".repeat(40), true],
  ["a", false],
  ["a".repeat(41), false],
  ["Your-App", false],
  ["your app", false],
  ["your.app", false],
  ["card", false],
  ["direct", false],
])("takes %j as an app's name: %s", (name, isTaken) => {
  expect(FIELDS.ref).toContain("2 to 40 lowercase letters, digits or hyphens, but not `card` or `direct`");
  expect(APP_NAME.test(name)).toBe(isTaken);
});

test("counts the app that the guide's example names", () => {
  open(BLACK_IN_RUSSIAN);
  startCounting();

  expect(sendReport).toHaveBeenCalledWith(expect.objectContaining({ type: "visit", from: "your-app" }));
});
