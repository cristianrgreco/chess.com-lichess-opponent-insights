# Website

Shows where a finished game from Chess.com or Lichess turned, and why. It uses the extension's name for now, kept in `src/config.js` and `index.html`. "Aftermove" was the working name. It isn't hosted yet. How it will be is in [Deploying](../api/DEPLOYING.md#hosting-the-website).

```bash
npm install
npm run dev
```

Then open http://localhost:5180 and type a username.

## How it works

- Everything runs in the browser. Games come from the sites' public APIs, or from the link when the extension opens the page, and Stockfish analyses them in up to four web workers.
- `../insights` works out what happened. This folder turns that into text, boards and puzzles.
- A link carries the whole game after the `#`, which browsers never send to a server: `/lichess/<id>#side=…&moves=…`. The card's links end in `&from=card`, so the page opens on the move that the card was about.
- Results are kept in the browser. When a change to the analysis should replace them, raise `ANALYSIS_VERSION` in `src/games/saved.js`.
- It only reads finished games, and asks Lichess for one thing at a time.
- The list of games and what was read from them are kept in the browser's IndexedDB. The next visit shows them at once and checks the sites for new games in the background, without analysing any. Looking for patterns also keeps Stockfish's answers, so opening one of those games is quick.
- It never analyses a game that the player didn't open. Finding what lost games have in common reads them all, so it waits for a click, shows how far it is and can be stopped.
- When a move wins something later, the puzzle plays the whole line, with the opponent's best answers in between.
- For the opponent's mistakes, the text says what the player could do about them, not what the opponent should have played.
- Moves in the text show their square on the board, but only for the insight that the board is showing.
- The language comes from the browser. The other language is only offered when the browser lists it, or as the way back.
- The board has the player's own colours. The extension reads them from the board on the page and puts them in the card's link (`&board=<light>-<dark>`), and the site remembers them. Without a link, it's Chess.com's green and Lichess's brown, the sites' defaults (`src/board-colours.js`).

## Text

All of it is in `src/text/en.js` and `src/text/ru.js`. Numbers are there as facts, and each language chooses its own words, cases and plurals. `npx vitest run -u` writes every sentence for 60 real games to a snapshot: read the changes there.

## Only in the local version

`npm run dev`, or a build with `--mode trial`, adds:

- **Every situation** (`/situations`): a real game for each story the site can tell.
- **A link to copy your answers** to "Was this useful?" at the bottom of the page. The local version sends nothing, so they stay in the browser.

## What it sends

Only the released build sends anything, from `src/reports.js` to `receiveReport` in the API: visits from the card, how long an analysis took or that it failed, and answers to "Was this useful?". When changing that, change `PRIVACY.md` and the About page too. A unit test checks that the API accepts feedback about every explanation the site can give.

## Tests

- `npm test`: text in both languages, reading games, puzzles and the engine's workers.
- `npm run test:e2e`: the built site in a real browser, with the real engine, from 320px wide to 1280px.

## Stockfish

`public/engine` is Stockfish.js 19.0.2 "lite single", unchanged, from https://github.com/nmrugg/stockfish.js. It's under the GPL 3.0, so the About page has to keep linking to its licence and source.
