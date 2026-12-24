import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { App } from "@/App.jsx";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

const GUIDE = readFileSync(path.resolve(import.meta.dirname, "../../LINKING.md"), "utf8");
const EXAMPLES = Array.from(
  GUIDE.matchAll(/^- `https:\/\/chessgameinsights\.com(\/\S+)`$/gm),
  ([, address]) => address,
);
const [WHITE, BLACK_IN_RUSSIAN, CHESSCOM] = EXAMPLES;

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
const ARCHIVE = "https://api.chess.com/pub/player/somebody/games/2026/12";
const ANSWERS = {
  "https://lichess.org/game/export/abcd1234?clocks=true": IMPORTED,
  "https://api.chess.com/pub/player/somebody/games/archives": { archives: [ARCHIVE] },
  [ARCHIVE]: {
    games: [
      {
        url: "https://www.chess.com/game/live/123456789",
        rules: "chess",
        time_class: "blitz",
        time_control: "180",
        end_time: 1_797_000_000,
        white: { username: "Opponent", rating: 1300, result: "win" },
        black: { username: "Somebody", rating: 1250, result: "resigned" },
        pgn: '[Event "Live Chess"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:02:59]} 1-0\n',
      },
    ],
  },
};

function open(address, answers = ANSWERS) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => (answers[url] ? Response.json(answers[url]) : new Response("", { status: 404 }))),
  );
  window.history.replaceState(null, "", address);
  render(<App />);
}

afterEach(() => vi.unstubAllGlobals());

test("the guide has an example for each site, and one with a language", () => {
  expect(EXAMPLES).toEqual([
    "/lichess/abcd1234?side=white",
    "/lichess/abcd1234?side=black&lang=ru",
    "/chesscom/123456789?as=somebody",
  ]);
});

test.each([
  ["a game imported to Lichess", WHITE, "Lichess. You won as White."],
  ["the other side of it, in Russian", BLACK_IN_RUSSIAN, "Lichess. Вы проиграли, играя за чёрных."],
  ["a Chess.com game", CHESSCOM, "Chess.com, 3+0. You resigned as Black."],
])("the guide's link opens %s", async (_, address, line) => {
  open(address);

  expect(await screen.findByText(line, { exact: false })).toBeVisible();
});

test("a link never opens an imported game that has no result", async () => {
  open(`${WHITE}&lang=en`, {
    "https://lichess.org/game/export/abcd1234?clocks=true": { ...IMPORTED, status: "started", winner: undefined },
  });

  expect(await screen.findByRole("heading", { level: 1, name: "This game isn’t over yet" })).toBeVisible();
});
