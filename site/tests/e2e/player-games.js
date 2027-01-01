import { expect, gameCalled } from "./fixtures.js";

export const LISTED = ["chesscom-031", "chesscom-037", "chesscom-014", "chesscom-047", "chesscom-003", "chesscom-047"];
const twelveOf = (ids) => Array.from({ length: 12 }, (_, i) => `chesscom-${ids[i % ids.length]}`);
export const BEHIND_ON_THE_CLOCK = twelveOf(["011", "082", "061"]);
export const WORSE_AFTER_THE_OPENING = twelveOf(["003", "033", "073", "107", "014", "099"]);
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
  {
    isDrawn = false,
    endedAt = (i) => 1_797_000_000 - i * 3600,
    nameOf = (i) => `Opponent${i}`,
    idOf = (i) => i + 1,
  } = {},
) {
  const games = ids.map((id, i) => {
    const game = gameCalled(id);
    const [winner, loser] = isDrawn ? ["agreed", "agreed"] : ["win", ENDINGS[game.ending]];
    const [yours, theirs] = game.result === "won" ? [winner, loser] : [loser, winner];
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

const LICHESS_STATUS = { checkmate: "mate", resignation: "resign", time: "outoftime" };

function toLichess(id, i) {
  const { side, result, ending, moves } = gameCalled(id);
  const theirSide = side === "white" ? "black" : "white";
  const endedAt = 1_797_000_000_000 - i * 3_600_000;
  const player = (name) => ({ user: { name }, rating: 1400 });
  return {
    id: `li${String(i).padStart(6, "0")}`,
    variant: "standard",
    rated: true,
    speed: "blitz",
    status: LICHESS_STATUS[ending],
    winner: result === "won" ? side : theirSide,
    source: "lobby",
    createdAt: endedAt - 360_000,
    lastMoveAt: endedAt,
    players: { [side]: player("Somebody"), [theirSide]: player(`Opponent${i}`) },
    clock: { initial: 180, increment: 0 },
    clocks: moves.map(({ ply, mine }) => 18_000 - ply * (mine ? 90 : 20)),
    moves: moves.map(({ san }) => san).join(" "),
  };
}

export const showLichessGamesLate = (page, ids) =>
  page.route("https://lichess.org/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.fulfill(json(ids.map((id, i) => JSON.stringify(toLichess(id, i))).join("\n")));
  });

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
