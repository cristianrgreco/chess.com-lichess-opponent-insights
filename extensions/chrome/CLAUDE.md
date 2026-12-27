# Chrome extension

The panels beside a game, and the card after it. `README.md` has the commands. Read `tests/e2e/CLAUDE.md` before writing or running an e2e test.

- `src/chesscom` and `src/lichess` read each site's page and lay out its panel. Each Lichess tab is one file in `src/lichess/views`, listed in `index.js` there.
- `src/shared` is what both panels say: `summary.js` works out the numbers, and `insights.js` picks the sentences.
- `src/postgame` is the card after a game. `src/background` and `src/offscreen` run Stockfish for it.
- `@insights` and `@site` are the source of `insights/` and `site/`. The extension ships what it imports from them, so when it starts to use another file there, check that the `pre-include` paths in `.github/release-drafter.yml` cover it.

## In the sites' pages

The panels are ordinary elements in the Chess.com and Lichess pages, so the sites' own styles apply to them:

- Chess.com sets sizes on bare elements such as `p`, `ul` and `h2`. The reset at the top of `src/shared/panel.css` undoes this, so add any new element type to it.
- Both sites use wider fonts than the e2e pages do, most of all in Russian, and the Lichess side column can be as narrow as 212px. Leave room around text.
- Colours come from the sites' CSS variables, so every theme works: light and dark on Chess.com, and light, dark and transparent on Lichess. Keep text contrast accessible.
- `main.jsx` has to import Lichess's mount first, because the order of the imports is the order of the CSS.

Both sites are translated into many languages, including their placeholders, page titles and game types. Recognise pages and read data from what isn't translated, such as URLs, classes, `data-` attributes and the clock, never from words or lists of words. When changing page scraping, add a unit test with the page in another language.

### When the page doesn't show what you need

The page often knows more than its markup says, and in every layout. Look in this order:

1. **The markup in every state:** each layout and mode, during a game and after it, signed in and out.
2. **The page's own objects,** from the browser's console: `window.context` and `document.querySelector("wc-chess-board").game` on Chess.com. The extension reaches them with a script in the page's own world (`page-user.iife.js` and `page-board.iife.js`). Copy only the one value that's needed, never the position or the moves of a game that's on.
3. **The site's code.** Lichess's is public (`lichess-org/lila`). For Chess.com, save the scripts that a game page loads (`performance.getEntriesByType("resource")`) and search them for a class name or label that's on the page, then follow it back to where its value comes from.

Minified names change with every deploy, so build on objects, elements and attributes, never on those. Then try it on real pages, because the code doesn't always say when a value is there.

## Chrome's traps

- **One background script and one offscreen page serve every tab.** Key what they keep by tab, and test with two tabs open.
- **Chrome stops the background script after about 30 seconds with nothing to do**, and starts it again for the next message. So ask it with one-off `sendMessage` calls, never a long-lived port, and keep nothing in its memory that a later message needs. Playwright keeps it running, which hid a sign-in that hung for players: use `stopBackgroundWorker` or `restartBackgroundWorker` from `tests/e2e/fixtures.js` to test this.
- **An update can come while a game page is open.** That page can't reach the background script any more, so everything the card asks for has to fail quietly (`canRequestCards`), and `chrome.i18n.getMessage` and `chrome.runtime.getURL` throw. Read what a later render needs once, when the script loads, as the sign-in screen's logo and the panel's label are.
- **`readStored` gives its fallback both when nothing is saved and when Chrome couldn't read it.** Don't use it where a failed read would lead to overwriting what's saved, as in `rating-request.js`.

## Which opponents are looked up

Not every opponent is a player whose games can be looked up. Looking up the wrong name is worse than showing nothing, because the panel then shows someone else's games as if they were the opponent's:

- **Chess.com bots** look like players: the page shows the bot's display name, such as "Grook" or "Gotham Chess", where the username goes, with a country flag. Many one-word bot names are also real accounts. Only the path tells them apart: bot games are at `/game/computer/<id>` or `/play/computer`, and the panel does nothing there.
- **Chess.com guests** are `Guest` and digits, with no flag. The panel does nothing for them.
- **Chess.com's placeholder** shows while it looks for an opponent: "Opponent" in the page's language, with no flag. The panel waits for the real name.
- **Anything else on Chess.com** that can't be a username (letters, digits, `_` and `-`) isn't looked up either.
- **Lichess** gives the username in the profile link's `href`, so the panel never reads a display name. Lichess bots are accounts with the BOT title and real games, so they're looked up like players. An opponent without a profile link isn't looked up.

**The player at the bottom isn't always the user.** Players turn the board round in the middle of a game (the `x` key), and Chess.com first draws the board with White at the bottom, then turns it for a player with Black, up to a second or two later. Taking the top player as the opponent showed players their own statistics, and sent us their name. So on Chess.com, `readPlayers` (`players.js`) pairs each player's name with their colour, for the panel and the card alike:

- It finds the user by name. Chess.com's page has the signed-in player in `window.context.user`, which only a script in the page's own world can read, so `page-user.iife.js` copies the username to `data-ca-username` on `<html>`. The same object holds tokens and the player's IP address: never copy anything else from it. Its scripts read the same field (December 2026).
- When neither name is the user's, in somebody else's game or signed out, the opponent is whoever is at the top, as `PRIVACY.md` says. Turning the board there looks up the other player.
- When the players change places, the colours change at once, but the names only after a transition. It waits for animation frames, which stop in a background tab, so an old name can stay next to a new colour for minutes. `readPlayers` reads nothing while Chess.com marks the old names as leaving (`v-leave-active`). Don't replace that with a delay.
- Theatre and Focus modes show the names in other elements (`.user-tagline-compact-username`), and the flag without `data-user-block-part`, so read both kinds. A player can start the next game without leaving either mode.
- Focus mode also hides the tabs, with the game's speed, and the list of moves. The board has them (`game` on `wc-chess-board`): Chess.com draws its own list from it. `page-board.iife.js` answers `ca-read-board` in the page's own world, and `board.js` asks. **It gives the moves only once the game has a result**, because the extension may never look at a game that's on. If the board can't give the speed, the panel goes away for a new opponent, and stays for the same one. Never carry the last game's speed over.
- When the layout changes after a game, Chess.com goes back to the first move and its clocks show the starting time. So the card only trusts a clock that shows no more than the board's last time for that player.
- **`every-mode.test.jsx` plays from one game to the next in every mode.** Add each new mode as a row, and each new feature as a step.
- When the next game is a kind that we don't look up (daily, Chess960), the panel goes away rather than keep the last opponent.
- **Lichess needs none of this.** It loads a new page for every game, and the names and colours in `.game__meta` come from its server, so turning the board doesn't change them. Its Zen mode only hides the side column, with the panel in it (checked in its source, December 2026).
- Nothing better pairs a name with its colour (checked in December 2026). The page's title says "White vs Black", but by Chess.com's own code not while a live game is on, and it's translated.

On Chess.com, `getChesscomGameInfo` alone decides who can be looked up. It only reads names once the address is a game's, because the address is what tells a bot from a player.

Keep the unit and e2e tests for each of these passing when changing how the panels find the opponent, and add any new kind to `NOT_LOOKED_UP` in `chesscom.spec.js` or `lichess.spec.js`, and to the unit tests. `test:e2e:sites` only opens a game between players, so check bot games as the `check-real-sites` skill describes. In production, a real player's 400 or 404 for a name that isn't a username usually means a new kind of opponent has got through.

## The panels during a game

They sit next to a game in progress:

- They must read at a glance. Animations that reveal data are short and run once, data never waits for an animation, and `prefers-reduced-motion` stops them all (at the end of `src/shared/panel.css`).
- Keep the two sites' panels consistent with each other.
- When there's nothing useful to show, such as for a guest or an unsupported game type, show nothing rather than adding a message.
- The Chess.com panel fits a window 720px tall without scrolling.
- The Chess.com panel covers part of the site's sidebar, with the moves, the chat and the draw and resign buttons, on most screens. So it opens when the data arrives, then stays open or closed as the player left it, in later games too (`usePanelOpen`). It never closes by itself, because nobody can say how long reading takes. The choice is in `chrome.storage.local`, not `sync`, so closing it on a laptop doesn't close it on a bigger screen.
- Chess.com's sidebar sits further right for players without ads, so the panel covers much more of it. To see that layout signed out, remove the `with-und` class from the page's `body`.

What they say is for a glance, by players of any level, so it has to be about right rather than proven:

- Naming the opponent's strong or weak opening is a hint, kept on purpose. It says little about their next games (3 points on average, for a gap of 26), but stricter rules only made it rare.
- It also has to say something about this opponent. Half of all bullet losses on Lichess are on time, so a share that's remarkable in rapid is normal in bullet. "Can be beaten on time" has a threshold for each game type (`NOTABLE_SHARE_OF_LOSSES_ON_TIME`), set so that it shows for about a third of players or fewer.

How the data is drawn:

- **Results** are a board of 64 squares, one for each game, so the API looks up 64 games (`NUMBER_OF_GAMES` in `api/src/core/analytics.js`). Change them together. The board groups the games by result, wins first, then draws, then losses, like the list beside it. Don't go back to the order they were played: it looked like noise at a glance.
- **Openings and endings** are proportions, drawn as bars. Every opening's bar has the same width, split into wins, draws and losses, and an ending's bar is as long as its percentage. Don't go back to a square for each game: the squares shrank when there were many, so their size looked as if it meant something.
- **The clock** has ten columns, one for each tenth of the clock, as tall as the typical (median) time per move there. The slowest is highlighted and labelled, and is the one that the insight names, so both take it from `isSlowest`. Columns with few moves are faint and can't be the slowest, unless all of them have few.
- On Lichess, the 64 squares turn into the bars and columns when the tab changes. Every game's square moves to its bar, and then all but one of each bar fade out (`merged`). See-through colours, such as the greys, look lighter while stacked, so those squares fade as they move. Don't make the greys opaque instead: the bars would lose contrast in the transparent theme.

While the games load, each tab and section shows its own outline: the text that's already known, and pale shapes where the rest will go. "Looking up their games" takes the place of the insight.

- Nothing moves when the games arrive, unless the opponent has fewer rows than the outline, such as three openings. Then, on Chess.com, what's below slides up from where the outline had it (`ca_settle`), but only if the panel was already open while they loaded (`openWhileLoading`): for the first opponent on a page it opens when the games arrive.
- When changing a view, change its outline too: `outline`, beside `layOut` in the tab's file, on Lichess, and `InsightsOutline.jsx` and `--ca-outline-height`, which has to match its rows, on Chess.com. The tests named "nothing moves" compare the two.
- The outline has the usual number of rows, checked on real players in December 2026: six openings on Chess.com, as most players have at least that many, and four ways to end a game, as most have some under "Other".
- The shapes are grey and the clock's columns are equally tall, so they can't be read as data.
- Every shape has `ca_shine`, the light band that Chess.com's own loading blocks have: the user noticed a single one without it, and that ours didn't match (26 December 2026). Its colour, speed and width come from `cc-skeleton-grid-item` in Chess.com's styles. Lichess has no such blocks, so it gets the same band, stronger in its light themes, where the shapes are paler.
- Put `ca_shine` on each shape, not on a group, or the band also lights the gaps. Don't build a shape on `ca_button`: its `all: unset` beats a single class, which is how the card's blank button lost its effect.

## Text

Text has to fit at its longest, not only with the test data:

- Phrases and labels stay on one line in every column width. Only the sign-in, error and card texts may wrap, and not the card's button.
- Opening names can be any length, so they end in an ellipsis, with the full name in `title`.
- `tests/e2e/longest-phrases.spec.js` checks every text in the panels, in both languages and every column width, for opponents that bring out the longest phrases. When adding a phrase, make sure one of its `OPPONENTS` shows the longest form.
- Choose shorter wording before changing the layout. Where Russian still needs more room, give it some with `RESULTS_TEXT_WIDTHS` (`tiles.js`) on Lichess and `:lang(ru)` in the CSS on Chess.com.

The panels' text is in `_locales/<language>/messages.json`, read with `t` and `tCount` from `src/shared/i18n.js`. So are the cards about a single fact, such as a missed mate or the clock (`hook…`). A card about the turning point takes its text from `site/src/text`, which the website uses too.

- Add every message to both languages, with each plural form that the language uses. A unit test checks both.
- `_one` isn't only for 1: in Russian it also covers 21, 31 and so on. Use a separate message for text about exactly one game.
- Chrome picks the language of the browser, not of the site. Browsers in any other language get English.
- Take Russian chess terms from the sites instead of translating them: Lichess's are in `translation/dest/*/ru-RU.xml` in the `lichess-org/lila` repo, and Chess.com's are in `window.chesscom_translations` on any `chess.com/ru` page. Avoid words for the endgame ("эндшпиль", "окончание") when talking about how a game ended. Say "соперник" for the opponent.
- Opening names come from the sites in English. `src/shared/opening-families/ru.json` translates the main name, such as "Sicilian Defense", and the variation stays in English. Only add names that Chess.com's Russian openings page (`chess.com/ru/openings`) or Russian Wikipedia uses, and leave the rest in English, as Chess.com does. Lichess doesn't translate opening names.

When a change adds, removes or renames a feature, update in the same pull request:

- every language's `store/<language>/description.txt`, following "The listing" in the `release-with-store-listing` skill
- the extension's name and short description in `_locales`, if they need it: the store takes them from there
- the repo's `README.md`, which shows the same features.

## Adding things

**An insight in the panels:** add it to `insights.js`, `insights.test.js` and both languages, and give `OPPONENTS` an opponent with its longest form. A new kind also needs a place in `StandsOut.jsx` on Chess.com, a tab that names it as its `insight` on Lichess, and their outlines. If it needs a new field from the API, it has to cope with a response that doesn't have the field yet: see `api/CLAUDE.md`.

**A language:** start with the website's text (`site/CLAUDE.md`), because the card uses it: in a language that `site/src/text` doesn't have, every card silently falls back to a single fact. Then `_locales`, `opening-name.js`, `RESULTS_TEXT_WIDTHS` (the Lichess panel breaks without an entry), `LONGEST_TEXT_UNDER_A_LONG_TITLE` (without one, every long title on Lichess goes above the board), `:lang()` in `ChesscomApp.css`, `store/`, `tests/e2e/store-texts.js`, `tests/headlines.js`, and every test that lists `"en", "ru"`. The release needs `release-with-store-listing`.

## The card after a game

It shows the one thing most worth knowing about the game, from Stockfish, and links to the website, whose address is in `.env`.

- **The engine only ever reads finished games**, even unseen or on a server. Chess.com's fair play policy says "Do not perform any automated analysis or 'blunder checking' of your games in progress", and that it can detect such tools, so players could lose their accounts. The background script opens `src/offscreen` only for a finished game, and closes it once no card is being read. `postgame.spec.js` checks this.
- Each tab looks after its own game, and tabs don't affect each other. An analysis stops (`STOP_POSTGAME_ANALYSIS`) when the next game starts in that tab, or when the page goes away, and the card then shows only facts, from `findFact`. The policy also bans tools "that analyze positions during play" without saying whether that covers a finished game while another is on in another tab. The user knows, and decided on 22 December 2026 that a game in one tab doesn't stop the engine in the others.
- The user decided on 20 December 2026 that the engine may run in the extension after a game. Chess.com's page about its API tells extensions not to provide "engine analysis, move suggestions, automation, or anything else that could violate our Fair Play Policy". That policy is about games in progress, but the page makes no exception for finished games, so it's a grey area. The user was told so again on 21 December 2026, and chose to ship it.
- Nothing about the game shows while it's on. If the moves don't replay, or it isn't clear that the game was the player's own, show no card.
- To be ready in about 2 seconds, the card only works out the game's story (`onlyTheStory`), and `choose-card.js` picks what it says. Its link names the move it talked about (`&move=`), so the website opens there even when its fuller analysis tells the story differently. The link also says whether Stockfish had read the game (`&card=`), and the background script adds the extension's version (`&version=`) and why Stockfish hadn't (`&why=`: stopped, slow or failed). The website drops any `why` that isn't in `site/src/usage/contract.js`. The outline shows the engine's progress while it reads.
- The card's bar has to keep moving until the card is there. Nobody knows how many rounds of checking are left, so the bar can't know the total: the first read fills 20%, and each round takes most of what remains (`insights/src/progress.js`, for the website too). A typical game gets to about 77%, so the bar fills just before the card appears, which delays the card by a quarter of a second (`BAR_FILLS_MS`). It used to appear at 62%, which the user found sudden (27 December 2026).
- While it reads, the card says what the website says, but the title names the move ("Reading move 20"), because the website's "Move 20: looking 10 moves ahead" wrapped under the bar and the user disliked that. The user also found "Checking 2 moves" vague (27 December 2026). Don't write "depth 10" for "10 moves ahead": depth counts each side's moves, so it would be depth 20, which only engine users understand.
- The card's board looks like the website's: the same position, the squares of the last move marked, and an arrow for the better move or the answer to it. The user expects the two to match (25 December 2026), so a test compares them. Cards about a missed checkmate or a long think show the board before that move instead, because it's the position to look at.
- A slow computer may take minutes, and the user would rather wait than lose Stockfish's answer (24 December 2026), so the card waits up to four. Chrome's own limit is five for one request to the background script. It doesn't stop the script while the page waits for the answer: tried without Playwright, which keeps the script running, in Chromium with an engine that took over 200 seconds.
- If the engine can't start or takes over four minutes, the card falls back to `findFact`: a missed mate in one, the clocks, or a plain "What decided it?". Without Stockfish, a card must not judge a position. Cards about material or a missed piece were misleading in 39 of 303 real games.
- The Lichess tab is called "Review", or «Разбор»: five tabs leave little room, so don't lengthen it, and the narrowest columns show a flag instead. Once it's there, it stays. If Lichess is busy or the game can't be read, the card links to the website instead of going away.
- On Lichess, the card has two layouts, and `card-fit.js` picks one. From a 345px column, the title and text go beside the board: that's what the longest Russian words in a headline need. In narrower columns, and for words too long to fit there (`fits-beside-the-board.js`), the title goes above a smaller board. Lichess's column is 250 to 350px wide on a computer, so both are common: look at a change in both, with and without the "Rate us" line, which takes height from the board.
- The card has to fit its longest text in both languages: `longest-phrases.spec.js` checks every kind of card, with the real games in `tests/e2e/data/finished-games.json`. When adding a kind, add a game for it there. Then, and after changing a card's words, run `npx vitest run card-texts -u`: it writes the texts that the browser tests measure, in `tests/e2e/data/card-texts`.
- The card and the website draw the board in the player's own colours (`read-board-colours.js`). Neither site gives the theme a name that both share: Chess.com's image addresses hold random IDs. So the extension samples a light and a dark square from the board's own image, and falls back to the site's default, which is green on Chess.com and brown on Lichess. Don't copy the player's pieces: Chess.com's aren't free to use, and many of Lichess's forbid commercial use.

### "Rate us" and "Report a problem"

These links show under every card after a player's first five games, until they click the cross (`rating-request.js`). The user asked for as little friction as possible, and for nothing cleverer than that (22 December 2026): no dialog, no stars of our own, no waiting for a win, and no hiding the line when a link is clicked or after some time.

- Both links are always there together, with the same words for everyone. Don't send happy players to the reviews and unhappy ones elsewhere, and don't offer anything for a rating: the store's policies forbid manipulating ratings.
- It's in `chrome.storage.sync`, so closing it on one computer closes it on the others. Nothing is sent, so nobody knows how many clicked: compare the store's ratings instead.
- "Report a problem" opens the store's support page, not GitHub, where players would need an account. The user turned on the store's support hub on 22 December 2026 (**Settings**, **Item support**, in the dashboard). The page still sends players on to GitHub's issues until a release goes out with the listing's support URL removed.
- To see it, run `chrome.storage.sync.set({ ratingRequest: { games: 5 } })` in the extension's service worker, then finish a game.

### How the sites mark the end of a game

Checked in December 2026:

- **Chess.com:** `.result-row .game-result` has the result. The link in its window says how the game ended, after the `#`, in every language. Resign and draw buttons are only there for players, and say when a game is on. We read that in Chess.com's own code, but haven't seen it signed in yet.
- **Chess.com's times** don't include a move that was never made, such as the think before resigning or running out of time. `inferTimeControl` allows for that.
- **Whose game it was** on Chess.com comes from the signed-in player's name (`readPlayers`), so the card also shows after a reload. The address can change to `/live/game/<id>` once the page has loaded.
- **Lichess after a reload** shows its players the usual game page again, without `playing` on the `body`, so the whole panel comes back there. Everyone else, and the players at the short address or `/game/<id>/white`, get an analysis page, where a player's card goes under the game's details (`LichessFinishedGame.jsx`). Nothing limits its height there. Lichess removes the space above the chat on that page, so the card adds its own below it. Lichess shows automated browsers a bot check, so ask the user for a screenshot of that page.
- **Lichess's addresses** are `/game/<id>` for players and watchers alike, with the ID in the first 8 characters. The older `/<id>` still works (`getLichessGameId`). Test both: the card was once missing on every game, because the tests only used the older one.
- **Lichess:** `.result-wrap .result` appears without a reload, and is empty for an aborted game. Its game export has one more clock than moves when the clock was running at the end.
