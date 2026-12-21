import { getLichessGameInfo, isLichessGamePage, readOwnFinishedGame } from "@/lichess/game-info.js";
import { loadPage } from "../page-fixtures.js";

test("recognises the page of a game the user is playing", () => {
  expect(isLichessGamePage(loadPage("lichess-game.html"))).toBe(true);
});

test.each([
  ["a game the user is watching", (html) => html.replace('class="playing fixed-scroll"', "")],
  ["another kind of page", (html) => html.replace('<main class="round">', '<main class="analyse">')],
])("does not recognise %s", (_, modify) => {
  expect(isLichessGamePage(loadPage("lichess-game.html", modify))).toBe(false);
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

const GAME_SETUP = '3+2 • Rated • <span title="Fast games: 3 to 8 minutes">Blitz</span>';
const withSetup = (setup) => (html) => html.replace(GAME_SETUP, setup);

test.each([
  ["Spanish", "Jugar", '3+2 • Por puntos • <span title="Partidas rápidas: de 3 a 8 minutos">Blitz</span>', "blitz"],
  ["German", "Spielen", '10+5 • Gewertet • <span title="Schnellschach">Schnellschach</span>', "rapid"],
  ["Russian", "Игра", '1+0 • Рейтинговая • <span title="Очень быстрые партии">Пуля</span>', "bullet"],
])("reads the game in %s", (_, play, setup, gameType) => {
  const page = loadPage("lichess-game.html", (html) =>
    withSetup(setup)(html).replace("Play OpponentName", `${play} OpponentName`),
  );

  expect(isLichessGamePage(page)).toBe(true);
  expect(getLichessGameInfo(page)).toEqual({
    user: "MyUser",
    opponent: "OpponentName",
    opponentColour: "white",
    gameType,
  });
});

test.each([
  ["¼+0", "ultraBullet"],
  ["½+0", "bullet"],
  ["0+1", "bullet"],
  ["¾+0", "bullet"],
  ["1.5+0", "bullet"],
  ["2+1", "bullet"],
  ["2+2", "blitz"],
  ["3+0", "blitz"],
  ["5+3", "blitz"],
  ["5+5", "rapid"],
  ["8+0", "rapid"],
  ["15+10", "rapid"],
  ["25+0", "classical"],
  ["30+20", "classical"],
  ["180+180", "classical"],
])("works out the game type of a %s game as Lichess does (%s)", (clock, gameType) => {
  const page = loadPage("lichess-game.html", withSetup(`${clock} • Rated • <span title="">Type</span>`));

  expect(getLichessGameInfo(page).gameType).toEqual(gameType);
});

test("isn't confused by a number before the clock", () => {
  const page = loadPage("lichess-game.html", withSetup(`<a class="bookmark"><span>12</span></a>${GAME_SETUP}`));

  expect(getLichessGameInfo(page).gameType).toEqual("blitz");
});

test.each([
  ["the user is not logged in", (html) => html.replace('<a id="user_tag" href="/@/MyUser">MyUser</a>', "")],
  [
    "the opponent is anonymous",
    (html) => html.replace('<a class="user-link" href="/@/OpponentName">OpponentName</a>', "Anonymous"),
  ],
  ["the game setup is missing", withSetup("")],
  ["the game is a variant", withSetup('3+2 • Rated • <a class="variant-link" href="/variant/chess960">CHESS960</a>')],
  [
    "the game is correspondence",
    withSetup(
      '<span title="Correspondence">3 days</span> • Rated • <a class="variant-link" href="/faq">Correspondence</a>',
    ),
  ],
  ["the game has no time limit", withSetup('<span title="Unlimited">∞</span> • Casual • <span>Correspondence</span>')],
])("returns null when %s", (_, modify) => {
  expect(getLichessGameInfo(loadPage("lichess-game.html", modify))).toBeNull();
});

describe("a finished game that you open again", () => {
  const reopen = (html) =>
    html
      .replace('class="playing fixed-scroll"', "")
      .replace("(1790)</div>", '(1790) +9</div><section class="status">Белые сдались • Чёрные победили</section>');

  test("still has the panel, with the same opponent", () => {
    const page = loadPage("lichess-game.html", reopen);

    expect(isLichessGamePage(page)).toBe(true);
    expect(getLichessGameInfo(page)).toMatchObject({ opponent: "OpponentName", opponentColour: "white" });
  });

  test("has none when somebody else played it", () => {
    const page = loadPage("lichess-game.html", (html) => reopen(html).replaceAll("/@/MyUser", "/@/Stranger"));

    expect(isLichessGamePage(page)).toBe(false);
  });
});

describe("a finished game on the analysis page", () => {
  const finish = (html) =>
    html
      .replace('class="playing fixed-scroll"', "")
      .replace('<main class="round">', '<main class="analyse">')
      .replace('<aside class="round__side">', '<aside class="analyse__side">')
      .replace("(1790)</div>", '(1790)</div><section class="status">Мат • Белые победили</section>');

  test("is yours when you're one of its players", () => {
    expect(readOwnFinishedGame(loadPage("lichess-game.html", finish))).toEqual({
      user: "MyUser",
      opponentColour: "white",
    });
  });

  test.each([
    ["somebody else played it", (html) => finish(html).replaceAll("/@/MyUser", "/@/Stranger")],
    ["you're signed out", (html) => finish(html).replace('id="user_tag"', "")],
    ["it's a variant", (html) => finish(html).replace("3+2", '<a class="variant-link">Chess960</a> 3+2')],
    ["it's still being played", (html) => html.replace("(1790)", "(1791)")],
  ])("isn't read when %s", (_, modify) => {
    expect(readOwnFinishedGame(loadPage("lichess-game.html", modify))).toBeNull();
  });
});
