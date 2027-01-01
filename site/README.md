# Website

Finds the turning point of a finished game from Chess.com or Lichess, and explains it. It's called Chess Game Insights, at https://chessgameinsights.com. The name is in `src/text`, `index.html` and `scripts/social-image.html`, and the address in `.env`. How it's hosted is in [Deploying](DEPLOYING.md).

It uses the code in `../insights`, so that needs its packages too:

```bash
npm ci --prefix ../insights
npm ci
npm run dev
```

Then open http://localhost:5180 and type a username.

## How it works

- Everything runs in the browser. Games come from the sites' public APIs, or from the link when the extension opens the page, and Stockfish analyses them in two to four web workers: one for every two processors, and never fewer than two, because on two processors the second worker saves about 40% of the time. The page downloads Stockfish once and hands it to all of them. While that takes, it says how much has arrived, and if it fails, it offers to try again.
- `../insights` works out what happened. This folder turns that into text, boards and puzzles.
- A link carries the whole game after the `#`, which browsers never send to a server: `/lichess/<id>#side=…&moves=…`. The card's links have `&from=card`, so the page opens on the move that the card was about, and `&answers=`, what Stockfish told the card. The page keeps those answers and asks Stockfish only for the rest, so nearly every explanation shows at once. A card about a missed piece or a long think still waits for Stockfish, because the extension never looked closely at that move, and a card about a missed checkmate has no answers at all.
- Other apps can link here too: [Linking to a game](LINKING.md) is the contract for them, and only covers addresses without a `#`.
- Results are kept in the browser. When a change to the analysis should replace them, raise `ANALYSIS_VERSION` in `src/storage/saved.js`.
- `src/library/analyses.js` is the one place that has a game read and keeps what was found, for the game's page and the background alike. It keeps the story as soon as there is one, and Stockfish's answers whenever the reading stops, so the list shows a game that the player left early, and the next reading goes on from there. The game's page opens on what's kept from its first frame, and only says that it's reading when there's nothing yet.
- It only reads finished games, and asks Lichess for one thing at a time.
- `src/library/library.js` holds the player's games from both sites, 30 from each at a time, and what was read from them. It's all kept in IndexedDB, so the next visit shows it at once and only checks for new games. Lichess sends its games one at a time, about 50 in two seconds and never fewer for a smaller `max`, so it's only asked for those that started since the newest saved one (`since`), and any that started within a minute before it, because the games of a simul start together and end in any order. After a long break it gets everything back to that game, up to 200 games. "Show older games" gets the next 30, and never shows a stretch of time that only one site has been read for.
- Chess.com can take half an hour or more to list a new game. So a game that's opened from the extension's card goes into the list at once (`handOver` in `library.js`), and "Missing a game?" beside the newest day says why others may be missing. It's kept apart from the site's own list, and shows until Chess.com lists it, for a day at most. The card's link says when the game ended (`ended`), and without that it isn't added.
- It learns a player's name from the form, or from a card's link when it doesn't have one for that site yet. The games page shows both names, and offers to add the one that's missing.
- It reads those games quietly in the background (`src/library/background-reading.js`), lost ones first, so that patterns, headlines and comparisons need no click. It starts as soon as one site has answered. It reads up to three games at once with up to six Stockfish workers, always leaving two of the device's processors free and using two workers on devices with 4 GB of memory or less (`readingCapacity`); measured on a 10-core laptop, that's about 48 games a minute instead of 21 with two workers. It shows its progress in a small card at the bottom of the page, and each row still to come says "Analysing…" or "Waiting". Until Stockfish has been downloaded, they all wait and the card shows the download. It stops while a game is being opened or the tab is hidden, runs in one tab at a time, and has no pause: it only takes about a minute, and each game is read once. Once a game is read, its row says what mattered in it and draws the player's chances.
- The browser asks Chess.com and Lichess directly, never through our API, so their limits apply to each player on their own. Requests to a site wait for each other, as both sites ask, and a site that answers "too many requests" is left alone for a minute. The page of a linked game and the list of games often need the same month from Chess.com, so they share one answer (`shareJson`): the list takes one that's up to a minute old, but a linked game is always asked for again, because it may have just been shared. "Try again" skips the months that were over and didn't have it.
- When a move wins something within three moves, the puzzle asks for each of them: the card says what the opponent's best answer is, and "Find move 2 of 3" plays it and asks for the next. At the end it says what was won. Otherwise it stops at the one move.
- When a move was good but not the best, "Show a better move" plays the better one from there and compares the two: "That gives you 73%, and 21.Nd2 gives you 68%." The way back goes to the player's own move.
- After each moment, the main button goes to the next one in the same game that the player hasn't seen, the biggest swing first (`nextInsight`). "Next game" only comes when nothing is left.
- The answer to a puzzle stays hidden until it's found or asked for: the text says what kind of chance it was (`tease_…` messages), the arrow waits, and "Next time" never names the move. A test checks it for every recorded game.
- `/practice` replays five of the player's own turning points, from lost and drawn games. It uses the same code for moves as the game page (`src/hooks/useTries.js`). It takes only the site, the speed and the kind of mistake that were chosen in the list (`?site=`, `?speed=`, `?pattern=`). It starts with the first position found, keeps the set for the rest of the day while the player looks at a game, and says what the set had in common. What wasn't found first time comes back the next day, and the rest after two weeks.
- A better move is shown until its captures are over, so a sacrifice doesn't stop a piece down. "What if" answers the most tempting capture against it, and each player's row shows what they're ahead by.
- A won game opens on the player's best move, if there was one that wasn't obvious (`story.best` from `../insights`).
- Stepping through the game, each slip says what was wrong with it, and other moves only speak when there's something to say (`src/game/played-move.js`, `src/hooks/usePlayedMoves.js`).
- When the same kind of mistake turns a game again after the player has replayed one, the card looks back at the earlier game (`src/library/since-replayed.js`).
- The games page says what happens to the player more often than to others: being behind on the clock, losing on time, coming out of the opening worse, letting wins go and making mistakes in a rush (`src/library/level.js`). Each shows the player's number beside the average. The first two need only the moves and clocks, so they're there before Stockfish. The others wait until every game has been read.
- Any move can be tried on the board, for either side and at any point of the game (`src/game/what-if.js`, `src/game/puzzle.js`, `src/hooks/useTries.js`). Stockfish answers with the player's chances, the reason when there's a concrete one, and the best reply, and the player can go on from there. At a position where the page knows a better move, it also says whether this one was as good, just as after "Try it yourself", and "Show the move" gives the answer after one that wasn't. "See what follows" plays the line that Stockfish expects, and the step buttons walk through all of it, back into the game. A piece of the side that has just moved takes that move back first, so a move can be replaced in one go.
- For the opponent's mistakes, the text says what the player could do about them, not what the opponent should have played.
- Moves in the text show their square on the board, but only for the insight that the board is showing. The extension's card does the same, with the same `src/text/find-moves.js`. Castling says whose it was only with its number (`14.O-O`), or right after a numbered move by White, so it's left alone in "You played O-O".
- The language comes from the browser. The other language is only offered when the browser lists it, or as the way back.
- The board has the player's own colours. The extension reads them from the board on the page and puts them in the card's link (`&board=<light>-<dark>`), and the site remembers them. Without a link, it's Chess.com's green and Lichess's brown, the sites' defaults (`src/board/colours.js`).

## Home page and link previews

- The home page introduces the website and the Chrome extension. Its picture of the extension is the one in the repo's README, in the visitor's language, straight from `extensions/chrome/readme`, so it's always current.
- The home page's three examples open at once, without Stockfish: its answers for them come with the website, in `src/library/example-answers`, and are only loaded when an example is opened. They go through the same analysis as any other game. When what Stockfish is asked changes, or Stockfish itself, `npm test` fails until they're recorded again: run `npm run record-games` in `../insights`, then `npm run record-examples` here. A new example has to be one of the recorded games, and needs the second command too.
- `index.html` has the description and the link preview for every address, because the services that make previews don't run JavaScript. The preview's picture is `public/social.png`: remake it with `npm run social-image` when the first example or the headline changes. `VITE_SITE_URL` gives it a full address, from `.env` or the build's environment.
- The pictures of the website in the repo's README are in `readme/`. Remake them with `npm run readme-pictures`, after `npm run store-pictures`, because two of them are made from the store screenshots' pieces.
- `/privacy` is the website's own policy. The extension has another, `PRIVACY.md`. Change the page in the same pull request as anything that it describes.

## Look

- Every page with a board uses `GameFrame`, so the board has the same size and place while a game is read, reviewed or replayed. It stays in view beside the story, with the chart under it. The board is as big as it can be with the chart still in view: about half of the page, less in a short window. The page grows to 1520px.
- Text is 13, 15 or 17px, section headings 20px, card headings 22px. The chequered background is only behind the top of the home page and fades out below it: across a whole page it looked amateurish and competed with the board.
- Buttons do something with the game, or go to the next one. Underlined text goes to another page, such as "Your games" or "Open it on Chess.com". The user found it inconsistent when both did the same kind of thing (27 December 2026). A dotted underline isn't a link: it's under what shows more when you point at it, a move's square or the answer to "Missing a game?". So it never becomes a full one, and the text keeps its colour: the user asked whether it was a link when they changed.
- Buttons have three ranks, and each looks the same in cards and on the page:
  - **Teal (`button--main`):** the next step. A card has one at most.
  - **A border:** another option, such as "Try it yourself". `button--small` is for those away from the card's row of buttons, such as "See move 12" and the "Next game" at the top.
  - **No border (`button--back`):** the way back, or "Cancel".
- An arrow (`Arrow`) at the end of a button or a row goes on to another key move or game, and one before the text goes back. What only changes the page, such as a mistake's card on the games page, has none. "Next game" is teal in the card only when the game has nothing left to show. The one at the top always has a border, because the player can skip ahead at any time.
- A pill filters the list, and is teal while it's on: the choices above the list, and the number of games on a mistake's card. The dashed one, "Add your Lichess games", is an empty place for a name.
- Buttons and filters have a clear edge (`--mute`). The usernames on the games page have no box, because they can't be pressed, and looked like the filters when they had one.
- A list of things to press, such as the key moves, is one card with a line between its rows. The games are cards of their own, because each has a board.
- Everything that stands on the page as a card or a row has the same edge (`--edge`), and buttons on the page have a border all round.

## Text

All of it is in `src/text/en.js` and `src/text/ru.js`. Numbers are there as facts, and each language chooses its own words, cases and plurals. `npx vitest run -u` writes every sentence for 62 real games to a snapshot: read the changes there.

## Only in the local version

`npm run dev` adds a link to copy your answers to "Was this useful?" at the bottom of the page. The local version sends nothing, so they stay in the browser.

## What it sends

Only the released build sends anything, to `receiveReport` in `server/`:

- **Counts**, from `src/usage/usage.js`: a visit once a day, the player's rating to within 200 points, which parts get used (`src/usage/contract.js`) and how often that browser had already used them that day, cards opened (with the extension's version, and why Stockfish hadn't read the game if it hadn't), how long an analysis took, in all and until the story showed, or how long the player stayed if they left before its end, how long a tried move waited for its answer or that it got none, and errors. They have no ID, so they can't be tied together. A browser can opt out on the privacy page, or by sending Global Privacy Control. One that saves nothing isn't counted either.
- **Answers to "Was this useful?"**, from `src/components/Feedback.jsx`. A note that's added after "Yes" is marked with `isAddedNote`, so that the answer counts once.

To count something new, add its name to `src/usage/contract.js` and call `countUse`. When what's sent changes, change `PRIVACY.md`, the website's privacy page and the `review-usage` skill too, which explains how to read it all. A unit test checks that the server accepts feedback about every explanation the site can give.

## Tests

- `npm test`: text in both languages, reading games, puzzles, usage counts and the engine's workers.
- `npm run test:e2e`: the built site in a real browser, under the hosted site's security policy, from 320px wide to 1280px. `contrast.spec.js` measures every text's contrast in light and dark mode with [axe-core](https://github.com/dequelabs/axe-core): run just that with `npm run test:contrast`. Anything that the policy blocks fails the test, and so does any uncaught error.

Stockfish is slow, so the browser tests replay its answers: `tests/e2e/recorded-engine-worker.js` stands in for Stockfish.js, with the answers that `../insights` recorded for 62 real games. It starts the real engine for a position that isn't among them. Only `engine.spec.js` always uses the real engine, in a Playwright project of its own with longer timeouts. `npx playwright test` alone doesn't build, so after any change run `npx vite build` before it, or it tests the last build and passes: `npx vite build && npx playwright test --project "real engine"` for just those tests, and `git checkout <commit> -- src` before the build to see whether a new test fails without its fix.

- Use one of the recorded games in a new test, or it'll be slow. They have `"recorded": true` in `../insights/tests/fixtures/games.json`.
- A route that a test adds to the page answers before the recorded engine does. If its pattern also matches `/engine/`, call `route.fallback()` for that, or the real engine runs and a page takes a minute. The test then fails and says so. To try another commit's website, serve it with `serveWebsite` from the `show-before-after` skill rather than routing its files.
- The recorded engine answers at once. To see the page while it's still reading, hold the engine back with `holdEngine`. To see it while Stockfish is still downloading, or when that fails, use `holdDownload`. To see a story while the other moves are still being explained, use `answerOnlyTheStory`.
- Add a browser test for what only a browser can show: layout, dragging, saved data, and a journey through the pages. It also has to be worth one: see "Checks" in the root `CLAUDE.md`. Text, counts and rules are quicker to test in `tests/unit`.

## Stockfish

`public/engine` is Stockfish.js 19.0.2 "lite single", unchanged, from https://github.com/nmrugg/stockfish.js. It's under the GPL 3.0, so the About page has to keep linking to its licence and source.

## Players at your level

`public/people` has nine small neural networks from [Maia](https://github.com/CSSLab/maia-chess), unpacked and otherwise unchanged, under the GPL 3.0, so the About page links to their licence and source too. Each was trained on the games of Lichess players around one rating, and says how likely they are to play each move. `../insights/src/people` runs one in plain JavaScript, in a worker (`src/people/people-worker.js`), about 25 ms for a position. The page downloads only the one for the player's level, 1.3 MB, once Stockfish has arrived and has read the game once. The explanations wait for it for a second at most. If it's late or fails, the sentence about the player's level is left out, and nothing else changes. Games read in the background don't use it.

`../insights/src/at-your-level.js` says when a sentence is allowed: see "Players at your level" in `../insights/README.md`.
