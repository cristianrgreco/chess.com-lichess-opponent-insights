import { getLichessGameInfo, isLichessGamePage } from "@/lichess/game-info.js";
import { loadPage } from "../page-fixtures.js";

test("recognises a game page from its title", () => {
  expect(isLichessGamePage(loadPage("lichess-game.html"))).toBe(true);
  expect(
    isLichessGamePage(loadPage("lichess-game.html", (html) => html.replace("Play OpponentName", "Analysis"))),
  ).toBe(false);
});

test("reads the game being played", () => {
  expect(getLichessGameInfo(loadPage("lichess-game.html"))).toEqual({
    user: "MyUser",
    opponent: "OpponentName",
    opponentColour: "white",
    gameType: "blitz",
  });
});

test("reads the opponent's colour from their player element", () => {
  const page = loadPage("lichess-game.html", (html) =>
    html
      .replace('class="player white"', 'class="player tmp"')
      .replace('class="player black"', 'class="player white"')
      .replace('class="player tmp"', 'class="player black"'),
  );

  expect(getLichessGameInfo(page).opponentColour).toEqual("black");
});

test("isn't confused by an opponent whose name contains the user's name", () => {
  const page = loadPage("lichess-game.html", (html) => html.replaceAll("OpponentName", "MyUser2"));

  expect(getLichessGameInfo(page)).toMatchObject({ opponent: "MyUser2", opponentColour: "white" });
});

test("compares usernames case-insensitively", () => {
  const page = loadPage("lichess-game.html", (html) => html.replace('href="/@/MyUser"', 'href="/@/myuser"'));

  expect(getLichessGameInfo(page)).toMatchObject({ user: "MyUser", opponent: "OpponentName" });
});

test("names UltraBullet games as Lichess's API does", () => {
  const page = loadPage("lichess-game.html", (html) =>
    html.replace(
      '<span title="Fast games: 3 to 8 minutes">Blitz</span>',
      '<span title="Insanely fast games: less than 30 seconds">UltraBullet</span>',
    ),
  );

  expect(getLichessGameInfo(page).gameType).toEqual("ultraBullet");
});

test.each([
  ["the user is not logged in", (html) => html.replace('<a id="user_tag" href="/@/MyUser">MyUser</a>', "")],
  [
    "the opponent is anonymous",
    (html) => html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a>', "Anonymous"),
  ],
  ["the game type is missing", (html) => html.replace('<span title="Fast games: 3 to 8 minutes">Blitz</span>', "")],
  [
    "the game type is unsupported",
    (html) =>
      html.replace(
        '<span title="Fast games: 3 to 8 minutes">Blitz</span>',
        '<span title="Correspondence">3 days</span>',
      ),
  ],
])("returns null when %s", (_, modify) => {
  expect(getLichessGameInfo(loadPage("lichess-game.html", modify))).toBeNull();
});
