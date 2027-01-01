<div align="center">

<img src="extensions/chrome/icons/logo_128x128.png" alt="" width="96">

# Chess.com/Lichess Opponent Insights

**Know your opponent before the first move. Find the turning point after the last.**

A Chrome extension that shows how your opponent plays when a game starts, and a free website, [Chess Game Insights](https://chessgameinsights.com), that finds the move that decided it.

<a href="https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg"><img src="extensions/chrome/readme/chrome-web-store-badge.png" alt="Available in the Chrome Web Store" height="58"></a>
<a href="https://chessgameinsights.com"><img src="site/readme/website-badge.png" alt="Open the website, Chess Game Insights" height="58"></a>

[![Version in the Chrome Web Store](https://img.shields.io/chrome-web-store/v/ldopalelffalhfdpfnljnepkglbocdgg?label=version&color=81b64c)](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/releases)
[![Users in the Chrome Web Store](https://img.shields.io/chrome-web-store/users/ldopalelffalhfdpfnljnepkglbocdgg?label=users&color=81b64c)](https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg)
[![Rating in the Chrome Web Store](https://img.shields.io/chrome-web-store/rating/ldopalelffalhfdpfnljnepkglbocdgg?label=rating&color=81b64c)](https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg)
[![Chrome extension workflow](https://img.shields.io/github/actions/workflow/status/cristianrgreco/chess.com-lichess-opponent-insights/chrome-extension.yml?branch=main&label=extension)](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/actions/workflows/chrome-extension.yml)
[![API workflow](https://img.shields.io/github/actions/workflow/status/cristianrgreco/chess.com-lichess-opponent-insights/api.yml?branch=main&label=API)](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/actions/workflows/api.yml)
[![Website workflow](https://img.shields.io/github/actions/workflow/status/cristianrgreco/chess.com-lichess-opponent-insights/website.yml?branch=main&label=website)](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/actions/workflows/website.yml)
[![Daily live tests](https://img.shields.io/github/actions/workflow/status/cristianrgreco/chess.com-lichess-opponent-insights/live.yml?branch=main&label=daily%20live%20tests)](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/actions/workflows/live.yml)

[The extension](#the-extension) · [The website](#the-website) · [Getting started](#getting-started) · [Privacy and fair play](#privacy-and-fair-play) · [How it works](#how-it-works) · [Development](#development)

</div>

![The extension's panels on Lichess and Chess.com, with an opponent's results, openings and clock habits](extensions/chrome/readme/hero.png)

## The extension

<table>
  <tr>
    <td width="50%">
      <h3>Results at a glance</h3>
      <p>Their last 64 games at this speed, with the colour they have now, one square each. Beside it, their current streak, rating against their best, puzzle rating, accuracy and how often they disconnect.</p>
    </td>
    <td width="50%"><img src="extensions/chrome/readme/results.png" alt="A board of 64 squares coloured by result: 36 won, 4 drawn and 24 lost, or 56% won as White"></td>
  </tr>
  <tr>
    <td>
      <h3>What stands out</h3>
      <p>The few things worth knowing before you move: how far they are from their best, their strongest or weakest opening, how they tend to lose, and when they slow down.</p>
    </td>
    <td><img src="extensions/chrome/readme/stands-out.png" alt="Well below their best, strong in the London System, can be beaten on time, and slowest from 4:30 to 4:00"></td>
  </tr>
  <tr>
    <td>
      <h3>Openings</h3>
      <p>The openings they play most, the variations they choose, and how they score with each opening.</p>
    </td>
    <td><img src="extensions/chrome/readme/openings.png" alt="Four openings, three of them with their variations, and a bar for the share of games won, drawn and lost, such as 15 won of 17 in the London System"></td>
  </tr>
  <tr>
    <td>
      <h3>How their games end</h3>
      <p>Checkmate, resignation or time, for their wins and their losses. See who plays on to the end, and who can be flagged.</p>
    </td>
    <td><img src="extensions/chrome/readme/endings.png" alt="Wins and losses by checkmate, resignation, time and other endings"></td>
  </tr>
  <tr>
    <td>
      <h3>Clock habits</h3>
      <p>How long they typically take over a move as their clock runs down, and when they're slowest.</p>
    </td>
    <td><img src="extensions/chrome/readme/clock.png" alt="Ten columns of their typical time per move as the clock runs down, with the slowest labelled 5.2s"></td>
  </tr>
  <tr>
    <td>
      <h3>The turning point of your game</h3>
      <p>When it's over, a card shows the move that mattered most, and why. Stockfish finds it on your computer in a few seconds. One click opens the whole game on <a href="#the-website">the website</a>.</p>
    </td>
    <td><img src="extensions/chrome/readme/postgame.png" alt="You were winning until move 14: they were already threatening Bg5+, which wins a queen"></td>
  </tr>
</table>

### Made for both sites

The panel follows each site's theme, light or dark, and appears in English or Russian to match your browser.

<table>
  <tr>
    <th width="50%">Chess.com</th>
    <th width="50%">Lichess</th>
  </tr>
  <tr>
    <td><img src="extensions/chrome/readme/chesscom-en.png" alt="The panel beside a Chess.com game"></td>
    <td><img src="extensions/chrome/readme/lichess-en.png" alt="The panel beside a Lichess game"></td>
  </tr>
</table>

## The website

[Chess Game Insights](https://chessgameinsights.com) explains your finished games from Chess.com and Lichess. It works with or without the extension: type your username, with nothing to install and no account.

<a href="https://chessgameinsights.com"><img src="site/readme/game.png" alt="A lost game on Chess Game Insights: move 14 decided it, and took the player's chances from 92% to 4%"></a>

<table>
  <tr>
    <td width="50%">
      <h3>Play it again, better</h3>
      <p>See the move that decided the game, why it mattered and a better one, or find it yourself on the board. After a win, see your best move. Step through the rest, and each slip says what was wrong with it. Try any other move too, and Stockfish answers it.</p>
    </td>
    <td width="50%"><img src="site/readme/play-again.png" alt="Nf4 works: Bg5+ can't win your queen any more, and you're at 71%"></td>
  </tr>
  <tr>
    <td>
      <h3>What keeps costing you games</h3>
      <p>The habits behind your losses, from your recent games on both sites, and whether the clock costs you more games than it costs others. Then replay those positions until you find the right move.</p>
    </td>
    <td><img src="site/readme/habits.png" alt="Missed their threat in 5 games, and left a piece in danger in 3"></td>
  </tr>
</table>

## Getting started

**The website:** open [chessgameinsights.com](https://chessgameinsights.com) and type your Chess.com or Lichess username.

**The extension:**

1. [Add the extension to Chrome](https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg).
2. Start a game against another player.
   - **Chess.com**: the panel slides in from the right. There's nothing to set up.
   - **Lichess**: connect your Lichess account from the panel the first time, because Lichess only shares a player's games with signed-in users.

The extension covers standard chess played on a clock: bullet, blitz and rapid on both sites, and also UltraBullet and classical on Lichess. It stays out of the way in games against Chess.com's bots and guests.

## Privacy and fair play

- **No help with your moves.** During a game it only reads your opponent's public game history, and never looks at the position or suggests moves. Stockfish only runs once the game is over, in your browser.
- **Nothing about you in the logs.** The extension sends the site, your opponent's username and colour, and the game's speed to this project's API, which has no database. Its logs keep those lookups, with your opponent's rating to within 200 points, for 14 days, to keep the service healthy and see what levels it's used at. The username is your opponent's public one, and nothing in the logs says who looked it up.
- **Your own games stay in your browser.** The card and [Chess Game Insights](https://chessgameinsights.com) analyse them there. The extension keeps its last ten cards in memory, until the browser closes. The website only sends us counts of what's used and how well it worked, with no name or ID, and your answer if you say whether an explanation was useful. You can opt out of the counts. To compare your moves with players at your level, it downloads a file for that level, to within 100 points.
- **A Lichess token without extra permissions.** Connecting asks Lichess for no access beyond your public data. The token is kept in Chrome's extension storage, and the API only passes it on to Lichess.

The [privacy policy](PRIVACY.md) has the details.

## How it works

**When a game starts**, the extension reads who you're playing from the game page and asks the API about them. The API fetches their recent games and ratings from the site, works out the insights and sends them back.

```mermaid
flowchart TB
    extension["Extension<br>(React)"] -- "opponent" --> api["API<br>(AWS Lambda)"]
    api -- "insights" --> extension
    api <-- "games, ratings" --> chesscom["Chess.com API"]
    api <-- "games, ratings" --> lichess["Lichess API"]
```

**When it's over**, nothing goes through the API. The extension reads the finished game and analyses it with Stockfish in your browser, then shows a card about the move that mattered most. The card's link carries the whole game and what Stockfish found after the `#`, which browsers never send to a server, and the website works out the rest in your browser too. It gets your other games straight from Chess.com and Lichess.

```mermaid
flowchart TB
    page["Finished game<br>(Chess.com or Lichess)"] -- "moves, clocks" --> stockfish["Extension<br>(Stockfish)"]
    stockfish -- "turning point" --> card["Card beside the board"]
    card -- "the game and Stockfish's answers, in the link" --> website["Chess Game Insights<br>(Stockfish)"]
    website -- "counts of what's used, answers" --> report["Report<br>(AWS Lambda)"]
```

| Folder                                    | What's in it                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [`extensions/chrome/`](extensions/chrome) | The Chrome extension, built with React and Vite, and its [store listing](extensions/chrome/store).            |
| [`api/`](api)                             | The AWS Lambda backend, which fetches and analyses an opponent's games. See [what it returns](api/README.md). |
| [`insights/`](insights)                   | Explains a finished game with Stockfish, for the card after a game and the website.                           |
| [`site/`](site)                           | The website, [Chess Game Insights](https://chessgameinsights.com), which analyses games in the browser.       |

## Development

You need Node 26 (see [`.nvmrc`](.nvmrc)), and Docker for the e2e tests.

```bash
git clone https://github.com/cristianrgreco/chess.com-lichess-opponent-insights.git
cd chess.com-lichess-opponent-insights/extensions/chrome
npm ci
npm run dev
```

Then open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose `extensions/chrome/dist`. The panel uses the deployed API, so there's no backend to run.

| To                                             | Read                                                  |
| ---------------------------------------------- | ----------------------------------------------------- |
| Work on the extension, test it or translate it | [The extension's README](extensions/chrome/README.md) |
| Work on the API                                | [The API's README](api/README.md)                     |
| Work on the website                            | [The website's README](site/README.md)                |
| Link to a game from your own app or website    | [Linking to a game](site/LINKING.md)                  |
| Work on how finished games are explained       | [The insights' README](insights/README.md)            |
| Deploy your own API                            | [Deploying](api/DEPLOYING.md)                         |
| Deploy your own website                        | [Deploying the website](site/DEPLOYING.md)            |
| Release a version to the Chrome Web Store      | [Releasing](extensions/chrome/RELEASING.md)           |
| Set up the GitHub repository                   | [GitHub setup](.github/SETUP.md)                      |

### CI

- **Pull requests** run the deterministic tests: unit and screenshot e2e tests, with no calls to Chess.com or Lichess.
- **Merging to `main`** deploys API and website changes, then smoke tests them for real, and adds extension changes to a draft release.
- **Publishing the draft release** submits the extension to the Chrome Web Store.
- **Daily**, the [live tests](.github/workflows/live.yml) check the API and extension against the real Chess.com and Lichess APIs, to catch upstream changes.

## Feedback

Found a bug, or want to see something else about your opponent or your games? [Open an issue](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/issues).

---

<div align="center">
<sub>An independent project, not affiliated with Chess.com or Lichess.</sub>
</div>
