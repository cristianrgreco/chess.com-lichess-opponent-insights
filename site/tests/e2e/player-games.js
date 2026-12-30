import { readGames } from "../../../insights/tests/support/games.js";
import { expect, gameCalled } from "./fixtures.js";

export const LISTED = ["chesscom-031", "chesscom-037", "chesscom-014", "chesscom-047", "chesscom-003", "chesscom-047"];
const ENDINGS = { checkmate: "checkmated", resignation: "resigned", time: "timeout" };

export const json = (body, status = 200) => ({
  status,
  body: typeof body === "string" ? body : JSON.stringify(body),
  headers: { "access-control-allow-origin": "*" },
});

const toPgn = ({ moves }) =>
  `[Event "Live Chess"]\n\n${moves
    .map(
      ({ san, clock, ply }) =>
        `${ply % 2 === 0 ? `${ply / 2 + 1}.` : `${(ply + 1) / 2}...`} ${san} {[%clk 0:00:${clock}]}`,
    )
    .join(" ")} 0-1`;

export async function showChesscomGames(
  page,
  ids,
  { endedAt = (i) => 1_797_000_000 - i * 3600, nameOf = (i) => `Opponent${i}`, idOf = (i) => i + 1 } = {},
) {
  const games = ids.map((id, i) => {
    const game = gameCalled(id);
    const yours = game.result === "won" ? "win" : ENDINGS[game.ending];
    const theirs = game.result === "won" ? ENDINGS[game.ending] : "win";
    const player = (username, rating, result) => ({ username, rating, result });
    const you = player("Somebody", 1052, yours);
    const them = player(nameOf(i), 1064 + i, theirs);
    return {
      url: `https://www.chess.com/game/live/${idOf(i)}`,
      rules: "chess",
      time_class: "blitz",
      time_control: "180",
      rated: true,
      end_time: endedAt(i),
      white: game.side === "white" ? you : them,
      black: game.side === "white" ? them : you,
      pgn: toPgn(game),
    };
  });
  await page.route("https://api.chess.com/**", (route) =>
    route.fulfill(
      route.request().url().endsWith("/archives")
        ? json({ archives: ["https://api.chess.com/pub/player/somebody/games/2026/12"] })
        : json({ games: games.toReversed() }),
    ),
  );
}

export async function showGames(page, ids) {
  await showChesscomGames(page, ids);
  await page.route("https://lichess.org/**", (route) => route.fulfill(json("", 429)));

  await page.goto("/");
  await page.getByLabel("Chess.com username").fill("somebody");
  await page.getByLabel("Lichess username").fill("somebody");
  await page.getByRole("button", { name: "Show my games" }).click();
  await expect(page.getByText("Too many requests")).toBeVisible();
}

export const rememberPlayer = (page, players = { chesscom: "somebody" }) =>
  page.addInitScript((saved) => localStorage.setItem("players", saved), JSON.stringify(players));

export const rows = (page) => page.locator(".game-row");
export const status = (page) => page.locator(".reading-status");

export async function everythingRead(page) {
  await expect(page.locator("a.game-row")).not.toHaveCount(0);
  await expect(status(page)).toHaveCount(0);
}

export const PRACTISED = readGames()
  .filter(({ recorded, id }) => recorded && id.startsWith("chesscom-"))
  .slice(0, 24)
  .map(({ id }) => id);

export async function openPractice(page) {
  await showChesscomGames(page, PRACTISED);
  await rememberPlayer(page);
  await page.goto("/games");
  await page.getByRole("link", { name: "Practice" }).click();
  await expect(page.getByRole("button", { name: "Play from here" })).toBeVisible();
}
