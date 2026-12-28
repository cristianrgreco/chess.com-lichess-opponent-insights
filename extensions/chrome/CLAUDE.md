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

The panels start as soon as the page's HTML is there (`run_at: document_end`), because by default Chrome waits for the page's images, for up to 200 ms. The sites' own scripts are still building the page then, so before you read or add anything, look in the site's code for what they do there after `DOMContentLoaded`:

- **Lichess's analysis page** copies its side column once the pieces have loaded, and puts the copy in its place (`ui/analyse/src/boot.ts`, December 2026). Everything that we added is then a copy that does nothing. So `mount.jsx` puts the real card back where its copy is. The usual game page keeps its column, and only draws the chat again.
- **Chess.com** may not have a board yet, so wait for `watchBoard`. `window.context`, with the signed-in player's name, is already set, by a script in the page's HTML.

Both sites are translated into many languages, including their placeholders, page titles and game types. Recognise pages and read data from what isn't translated, such as URLs, classes, `data-` attributes and the clock, never from words or lists of words. When changing page scraping, add a unit test with the page in another language.

### When the page doesn't show what you need

The page often knows more than its markup says, and in every layout. Look in this order:

1. **The markup in every state:** each layout and mode, during a game and after it, signed in and out.
2. **The page's own objects,** from the browser's console: `window.context` and `document.querySelector("wc-chess-board").game` on Chess.com. The extension reaches them with a script in the page's own world (`page-board.iife.js`). Copy only the values that are needed, never the position or the moves of a game that's on.
3. **The site's code.** Lichess's is public (`lichess-org/lila`). For Chess.com, save the scripts that a game page loads (`performance.getEntriesByType("resource")`) and search them for a class name or label that's on the page, then follow it back to where its value comes from.

Minified names change with every deploy, so build on objects, elements and attributes, never on those. Then try it on real pages, because the code doesn't always say when a value is there.

Then move everything that needs the same facts to the new source, and remove the old way.

## Chrome's traps

- **One background script and one offscreen page serve every page.** Key what they keep by the page that asked (`sender.documentId`), and answer only that page, never the whole tab. One tab can have several pages at once: the one on the screen, those that Back can bring back, and those that Chrome loads in advance. After Back, the page that returns asks for its card before the one being left says stop, so when the tab was the key, that stop ended the wrong reading. A page keeps its `documentId` when it comes back, and when one loaded in advance is shown (tried in Chromium, December 2026). It needs Chrome 106, and the card needs 109 anyway, for `chrome.offscreen`. Test with two tabs open, and with Back while both pages read.
- **Chrome stops the background script after about 30 seconds with nothing to do**, and starts it again for the next message. So ask it with one-off `sendMessage` calls, never a long-lived port, and keep nothing in its memory that a later message needs. Playwright keeps it running, which hid a sign-in that hung for players: use `stopBackgroundWorker` or `restartBackgroundWorker` from `tests/e2e/fixtures.js` to test this.
- **Don't ask the background script for what the panel can read itself.** It's usually asleep, and waking it took 50 to 100 ms, which every Lichess lookup had to wait for. The panel reads the Lichess token from `chrome.storage.sync`, which is safe: the site's own scripts can't reach that, or our script's memory, where the token has to be anyway for the request to our API. Put it nowhere else in the page: no element, attribute, event or console message. Only signing in needs the background script, because Chrome doesn't give `chrome.identity` to scripts in pages.
- **Read what decides the first picture before the first render,** such as the token, the saved tab and whether the Chess.com panel is open (`mount.jsx`). Read afterwards, it tells new players for a moment that we're looking up a game, shows the wrong tab, or flashes "Connect" at someone who's connected. `useWidth` measures before the first picture too. Give it an element without padding, because it measures the whole element.
- **An update can come while a game page is open.** Our script stays on that page, on Chess.com for every later game until the player reloads it, but every Chrome API that it calls throws. The panel has to carry on without them: one error in a render or an effect makes React remove the whole panel. So never call Chrome in a render. Read what it needs once, when the script loads, as `i18n.js` does with the language, `installed.js` with the logo's address and Chess.com's `mount.jsx` with whether the panel is open. Don't read it when a component mounts: the panel goes away for a guest and is mounted again for the next opponent, and after an update that read gave the fallback, which opened a panel that the player had closed. Everything else has to fail quietly: `storage.js` catches errors, and no card is started (`canRequestCards`), because even reading `chrome.runtime.onMessage` throws. An effect's cleanup runs then too, so it has to use the `onMessage` that the effect started with (`useAnalysisProgress`). `CHROME_AFTER_AN_UPDATE` in the unit tests and `updateExtension` in the e2e tests bring this about.
- **Players have older versions of Chrome,** and one missing API removes the whole panel: `Map.groupBy` did, in Chrome 109 to 116, from release 1.7.0 on. So ESLint and the unit tests check for APIs newer than Chrome 109, as "Older browsers" in `site/CLAUDE.md` describes. `src/polyfills.js` adds what the panels, the background script and the offscreen page need, so each of those three has to import it first. It can't help `page-board.iife.js`, which shares the page's own objects. Three things work differently there, and each has its own way round:
  - Before 111, Chrome ignores `world: "MAIN"` and runs `page-board.iife.js` outside the page, where it can't see the board. So it then loads itself into the page, and is in `web_accessible_resources` for that.
  - Before 111 there's no `color-mix`, and a colour that uses it with a `var()` isn't replaced by an older one but becomes transparent: losses, draws and the clock's bars were all invisible. So each one needs a plain colour in the `@supports not` block at the end of its file (`mixed-colours.test.js`).
  - Before 113, `chrome.offscreen` refuses the reason `WORKERS`, and with it the card's Stockfish. `BLOBS` is true as well, because the engine reaches its workers as one.

  Before saying that something works or doesn't in an older version, run the browser tests in that version, as `tests/e2e/CLAUDE.md` says, and look at the panel: those tests passed while the losses were invisible. Don't set `minimum_chrome_version` before a release with #197 is live: players below it get no more updates, so they'd keep a version that breaks. The `review-usage` skill says how to tell which versions can go.

- **Turning the extension off or removing it looks the same to that page as an update,** but then the panel has to go, and no opponent's name may be sent. Chrome has no signal for it, so `isInstalled` asks for the logo, which only answers while the extension is there. It does so once Chrome is gone, before a lookup and when the player comes back to the page. So every version has to keep `icons/logo_128x128.png` in `web_accessible_resources`: without it, an update takes the panel off every open page. A file that isn't listed there never answers, whatever Chrome's docs say about content scripts, and `use_dynamic_url` would change the address with each update. Only pages of the two sites can ask for it. During an update it doesn't answer for about 10 ms, so `isInstalled` asks twice (tried in Chromium, December 2026).
- **Back can bring a page back just as it was left,** scripts and all, from Chrome's back/forward cache. Chrome has closed its messages by then, so an answer that it was waiting for never comes. That left the card reading for ever, so `request-card.js` asks again on `pageshow`. Playwright turns this cache off, which hid it: to see it, launch with `ignoreDefaultArgs: ["--disable-back-forward-cache"]`, and call `goBack` with `waitUntil: "commit"`.
- **`readStored` gives its fallback both when nothing is saved and when Chrome couldn't read it.** Don't use it where a failed read would lead to overwriting what's saved, as in `rating-request.js`.

## Which opponents are looked up

Not every opponent is a player whose games can be looked up. Looking up the wrong name is worse than showing nothing, because the panel then shows someone else's games as if they were the opponent's:

- **Chess.com bots** look like players: the page and the board give the bot's display name, such as "Grook" or "Gotham Chess", where the username goes. Many one-word bot names are also real accounts. The address tells them apart: bot games are at `/game/computer/<id>` or `/play/computer`, and the panel does nothing there.
- **Chess.com guests** are `Guest` and digits. The panel does nothing for them, or for anything else that can't be a username (letters, digits, `_` and `-`).
- **Chess.com's daily games, variants and games from another starting position** (odds chess) aren't looked up. The panel goes away rather than keep the last opponent.
- **Lichess** gives the username in the profile link's `href`, so the panel never reads a display name. Lichess bots are accounts with the BOT title and real games, so they're looked up like players. An opponent without a profile link isn't looked up.

On Lichess, every game loads a new page, and the names and colours in `.game__meta` come from its server, so turning the board doesn't change them. Its Zen mode only hides the side column, with the panel in it (checked in its source, December 2026).

### Chess.com's board is the only source

Everything about a Chess.com game, on or finished, comes from its board: the `game` object on the `wc-chess-board` element. Chess.com gives it the names, colours, ratings, speed, moves, times and result in one call, `createGame`, when a game starts and again when it ends, in every layout. The page's own names, flags, tabs and list of moves differ between the normal layout, Theatre and Focus modes, change at different moments, or aren't there at all. **Don't read those, not even as a fallback:** we did, and each layout needed its own fix.

- `page-board.iife.js` reads the board in the page's own world, and `board.js` asks it (`readBoard`) and says when to ask again (`watchBoard`). The answer passes through `<html>`'s `data-ca-board`, and is deleted at once.
- **`watchBoard` follows the board's own events,** because in Focus mode a new game or a result changes nothing in the page's HTML. A `MutationObserver` there missed the end of a game and the next opponent. The board sends nothing for the pointer or while idle.
- **The moves are only read once the game has a result,** because the extension may never look at a game that's on.
- **A board can show a result while the game is on.** In a daily game, players try out moves on it, and a checkmate there counts as the result. So a game without a clock is only over once it has an `EndDate` header.
- `getType()` says `blitz` when there's no time control, so check `timeControl.get()` first. Before a game, the names are `?`. Odds chess says `chess`, and only its `FEN` header gives it away. The `Termination` header is translated.
- **The player at the bottom isn't always the user:** players turn the board (the `x` key), and Chess.com turns it a moment after drawing it. So find the user by name. It's in `window.context.user`, next to tokens and the player's IP address: never copy anything but the username. When neither name is the user's, the opponent is whoever is at the top, as `PRIVACY.md` says.
- **Two things still come from the page,** because the board doesn't have them: the clock of the player to move when the game ended, and how it ended, after the `#` in the link in Chess.com's window. After a change of layout, that clock can show the starting time again, so the card ignores one that shows more than the player had left.
- **The game's number comes from the address,** because the board doesn't have it: it has no function for it, and the headers that Chess.com makes for a game that was just played leave it out (read in its scripts, December 2026). The address can change before the board does, for example after Back or Forward, and then the last game would be read as the other one. No fixed wait is long enough. So a finished game keeps the number that it was first seen with (`numberFinishedGame`), and there's no card while the address has another number.
- If Chess.com changes the board, the panel shows nothing. That's on purpose: showing nothing is better than showing someone else's games.
- After changing any of this, run `test:e2e:sites`: it calls `createGame` on Chess.com's real board to go from one game to the next in each layout, without playing. That found the problem with Focus mode, which no other test showed.
- Chess.com looks for cheating tools on its pages by their elements, storage, files and fonts. We're not on its lists, and nothing in its code watches who reads the board (checked in December 2026). It does look for made-up pointer events on the board: never send any.

On Chess.com, `getChesscomGameInfo` alone decides who can be looked up. It only reads the board once the address is a game's, because the address is what tells a bot from a player.

Keep the unit and e2e tests for each of these passing when changing how the panels find the opponent, and add any new kind to `game-info.test.js` for Chess.com, or `NOT_LOOKED_UP` in `lichess.spec.js` and the unit tests for Lichess. `test:e2e:sites` only opens a game between players, so check bot games as the `check-real-sites` skill describes. In production, a real player's 400 or 404 for a name that isn't a username usually means a new kind of opponent has got through.

## The panels during a game

They sit next to a game in progress:

- They must read at a glance. Animations that reveal data are short and run once, data never waits for an animation, and `prefers-reduced-motion` stops them all (at the end of `src/shared/panel.css`).
- Keep the two sites' panels consistent with each other.
- When there's nothing useful to show, such as for a guest or an unsupported game type, show nothing rather than adding a message.
- The Chess.com panel fits a window 720px tall without scrolling. From 900px it shows one more opening and larger charts. That was 860px, and from there to 950px the end of the clock's chart was cut off, which includes a 1080p screen in Windows. `useTallWindow.js` and the media query in `ChesscomApp.css` have to name the same height, and `chesscom.spec.js` measures the heights around it.
- **The keyboard still belongs to the site.** Both sites step through the moves with the arrow keys, so clicking one of our tabs on Lichess doesn't take the focus (`onMouseDown`), and the arrow keys that change a tab don't reach Lichess as well (`Tabs.jsx`). A player who had clicked a tab was changing our tabs instead of the move.
- A button that goes away when it's pressed is a `PassingButton`, for the reason in `site/CLAUDE.md`. In the panels, the focus goes to the panel.
- `CardAnnouncement` says aloud that the game is being read, and then the card's title. It's the last thing in each panel, because `.ca_view:first-child` styles a panel without facts.
- In Windows' high-contrast mode, the browser replaces every background, which left all charts empty. A new chart belongs in the `forced-colors` rule at the end of `panel.css`.
- The Chess.com panel covers part of the site's sidebar, with the moves, the chat and the draw and resign buttons, on most screens. So it opens when the data arrives, if the opponent has any games, then stays open or closed as the player left it, in later games too (`useSavedOpen`). It never closes by itself, because nobody can say how long reading takes. The choice is in `chrome.storage.local`, not `sync`, so closing it on a laptop doesn't close it on a bigger screen.
- Chess.com's sidebar sits further right for players without ads, so the panel covers much more of it. To see that layout signed out, remove the `with-und` class from the page's `body`.

What they say is for a glance, by players of any level, so it has to be about right rather than proven:

- Naming the opponent's strong or weak opening is a hint, kept on purpose. It says little about their next games (3 points on average, for a gap of 26), but stricter rules only made it rare.
- Never show moves or a board for openings, only names and numbers. Chess.com's fair play policy allows opening books and explorers in Daily games only (read on 27 December 2026).
- The accuracy is one number beside the ratings, averaged over the opponent's recent analysed games in both colours, with the number of games in its tooltip, and "–" for fewer than three. The user chose this on 27 December 2026 over a range and over one for each opening: only about half of an opponent's main openings had an analysed game at all, and half of those had just one, while a single game is easily 15 points off the player's average.
- It also has to say something about this opponent. Half of all bullet losses on Lichess are on time, so a share that's remarkable in rapid is normal in bullet. "Can be beaten on time" has a threshold for each game type (`NOTABLE_SHARE_OF_LOSSES_ON_TIME`), set so that it shows for about a third of players or fewer.

How the data is drawn:

- **Results** are a board of 64 squares, one for each game, so the API looks up 64 games (`NUMBER_OF_GAMES` in `api/src/core/analytics.js`). Change them together. The board groups the games by result, wins first, then draws, then losses, like the list beside it. Don't go back to the order they were played: it looked like noise at a glance.
- **Openings and endings** are proportions, drawn as bars. Every opening's bar has the same width, split into wins, draws and losses, and an ending's bar is as long as its percentage. Don't go back to a square for each game: the squares shrank when there were many, so their size looked as if it meant something.
- **"What stands out" on Chess.com never repeats what the board beside it says.** It used to have a line about their form, which was the streak again in other words. The rating against their peak is there instead, as on Lichess's Results tab.
- **The squares on a closed panel's strip** go from wins at the top to losses at the bottom, like the board and every list beside it. Its tooltip says what it opens.
- **The red for losses** on Chess.com is the site's own, mixed with a dark grey. Mixed with a light one, it had only 1.03:1 against the green beside it for players with the most common kind of colour blindness (deuteranopia, simulated in the dark theme). Now it has 1.43:1, and still 3.8:1 against the panel for everyone else.
- **Endings have a legend for wins and losses** (`EndingsLegend.jsx`), because the two sides otherwise only differ by colour. Lichess's narrowest columns have no room for it.
- **Variations** are a line of names under their opening, each with its number of games ("Alapin ×5"), when they were played at least three times. The ones that don't fit on the line are hidden whole, by wrapping, and are in the tooltip. Both sites group openings by their main name (`summariseOpenings`): Chess.com's names have the variation at the end, and Lichess's come apart from the API. Players mostly repeat their variation: 35 to 42% of their later games in an opening had the same one, against 15% for other players. When there isn't room for everything, Lichess leaves out its row for the other openings, and Chess.com the last variations and openings (`fit-openings.js`, whose heights go with the window height in `useTallWindow.js`, the same as in `ChesscomApp.css`).
- **The clock** has ten columns, one for each tenth of the clock, as tall as the typical (median) time per move there. The slowest is highlighted and labelled, and is the one that the insight names, so both take it from `isSlowest`. Columns with few moves are faint and can't be the slowest, unless all of them have few.
- On Lichess, the 64 squares turn into the bars and columns when the tab changes. Every game's square moves to its bar, and then all but one of each bar fade out (`merged`). See-through colours, such as the greys, look lighter while stacked, so those squares fade as they move. Don't make the greys opaque instead: the bars would lose contrast in the transparent theme.

While the games load, each tab and section shows its own outline: the text that's already known, and pale shapes where the rest will go. "Looking up their games" takes the place of the insight.

- Nothing moves when the games arrive, unless the opponent has fewer rows than the outline, such as three openings. Then, on Chess.com, what's below slides up from where the outline had it (`ca_settle`), but only if the panel was already open while they loaded (`openWhileLoading`): for the first opponent on a page it opens when the games arrive.
- When changing a view, change its outline too: `outline`, beside `layOut` in the tab's file, on Lichess, and `InsightsOutline.jsx` and `--ca-outline-height`, which has to match its rows, on Chess.com. The tests named "nothing moves" compare the two. The openings on Chess.com take the same height for everyone with enough of them (`isFull`), whichever have variations, so that nothing below them moves.
- The outline has the usual rows, checked on real players in December 2026: on Chess.com, four openings in a tall window, three of them with variations, and three in a short one, two of them with variations. On Lichess, two openings with variations, two without, and the others. And four ways to end a game, as most have some under "Other".
- The shapes are grey and the clock's columns are equally tall, so they can't be read as data.
- Every shape has `ca_shine`, the light band that Chess.com's own loading blocks have: the user noticed a single one without it, and that ours didn't match (26 December 2026). Its colour, speed and width come from `cc-skeleton-grid-item` in Chess.com's styles. Lichess has no such blocks, so it gets the same band, stronger in its light themes, where the shapes are paler.
- Put `ca_shine` on each shape, not on a group, or the band also lights the gaps. Don't build a shape on `ca_button`: its `all: unset` beats a single class, which is how the card's blank button lost its effect.

## Text

Text has to fit at its longest, not only with the test data:

- Phrases and labels stay on one line in every column width. Only the sign-in, error and card texts may wrap, and not the card's button.
- Names of openings and variations can be any length, so they end in an ellipsis, with the full name in `title`.
- Lichess's narrowest column has room for four facts, and in Russian only just: that's why "Peak" is «Пик» there.
- `tests/e2e/longest-phrases.spec.js` checks every text in the panels, in both languages and every column width, for opponents that bring out the longest phrases. When adding a phrase, make sure one of its `OPPONENTS` shows the longest form.
- Choose shorter wording before changing the layout. Where Russian still needs more room, give it some with `RESULTS_TEXT_WIDTHS` (`tiles.js`) on Lichess and `:lang(ru)` in the CSS on Chess.com.

The panels' text is in `_locales/<language>/messages.json`, read with `t` and `tCount` from `src/shared/i18n.js`. So are the cards about a single fact, such as a missed mate or the clock (`hook…`). A card about the turning point takes its text from `site/src/text`, which the website uses too.

- Chrome only says which language to use. The page's script carries the texts of every language, about 15 KB each, because Chrome stops giving them once the extension is updated.
- Add every message to both languages, with each plural form that the language uses. A unit test checks both.
- `_one` isn't only for 1: in Russian it also covers 21, 31 and so on. Use a separate message for text about exactly one game.
- Chrome picks the language of the browser, not of the site. Browsers in any other language get English.
- Take Russian chess terms from the sites instead of translating them: Lichess's are in `translation/dest/*/ru-RU.xml` in the `lichess-org/lila` repo, and Chess.com's are in `window.chesscom_translations` on any `chess.com/ru` page. Avoid words for the endgame ("эндшпиль", "окончание") when talking about how a game ended. Say "соперник" for the opponent.
- Opening names come from the sites in English. `src/shared/opening-families/ru.json` translates the main name, such as "Sicilian Defense", and the variation stays in English. Only add names that Chess.com's Russian openings page (`chess.com/ru/openings`) or Russian Wikipedia uses, and leave the rest in English, as Chess.com does. Lichess doesn't translate opening names.
- Chess.com's names come without apostrophes and hyphens, because they're made from addresses ("Queens Gambit", "Caro Kann"). `punctuate` in `opening-name.js` puts them back, so that both panels write them the same way. It only knows the names that players meet often, and leaves the others as they are.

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
- Each page looks after its own game, and pages don't affect each other, in the same tab or in others. An analysis stops (`STOP_POSTGAME_ANALYSIS`) when the next game starts on that page, or when the page goes away, and the card then shows only facts, from `findFact`. The policy also bans tools "that analyze positions during play" without saying whether that covers a finished game while another is on in another tab. The user knows, and decided on 22 December 2026 that a game in one tab doesn't stop the engine in the others.
- The user decided on 20 December 2026 that the engine may run in the extension after a game. Chess.com's page about its API tells extensions not to provide "engine analysis, move suggestions, automation, or anything else that could violate our Fair Play Policy". That policy is about games in progress, but the page makes no exception for finished games, so it's a grey area. The user was told so again on 21 December 2026, and chose to ship it.
- Nothing about the game shows while it's on. If the moves don't replay, or it isn't clear that the game was the player's own, show no card.
- To be ready in about 2 seconds, the card only works out the game's story (`onlyTheStory`), and `choose-card.js` picks what it says. Its link names the move it talked about (`&move=`), so the website opens there even when its fuller analysis tells the story differently. The link also says whether Stockfish had read the game (`&card=`), and the background script adds the extension's version (`&version=`) and why Stockfish hadn't (`&why=`: stopped, slow or failed). The website drops any `why` that isn't in `site/src/usage/contract.js`. The outline shows the engine's progress while it reads.
- The card's bar has to keep moving until the card is there. Nobody knows how many rounds of checking are left, so the bar can't know the total: the first read fills 20%, and each round takes most of what remains (`insights/src/progress.js`, for the website too). A typical game gets to about 77%, so the bar fills just before the card appears, which delays the card by a quarter of a second (`BAR_FILLS_MS`). It used to appear at 62%, which the user found sudden (27 December 2026).
- While it reads, the card says what the website says: the title names the move ("Reading move 20"), because the user disliked a longer line that wrapped under the bar. Only "Looking" is missing from "10 moves ahead", because with it the line wraps on Lichess. The count stays on a line of its own, because the board beside it sets the height and most columns are too narrow for both. The user also found "Checking 2 moves" vague (27 December 2026). Don't write "depth 10" for "10 moves ahead": depth counts each side's moves, so it would be depth 20, which only engine users understand.
- The card's board looks like the website's: the same position, the squares of the last move marked, and an arrow for the better move or the answer to it. The user expects the two to match (25 December 2026), so a test compares them. Cards about a missed checkmate or a long think show the board before that move instead, because it's the position to look at.
- A slow computer may take minutes, and the user would rather wait than lose Stockfish's answer (24 December 2026), so the card waits up to four. Chrome's own limit is five for one request to the background script. It doesn't stop the script while the page waits for the answer: tried without Playwright, which keeps the script running, in Chromium with an engine that took over 200 seconds.
- If the engine can't start or takes over four minutes, the card falls back to `findFact`: a missed mate in one, the clocks, or a plain "What decided it?". Without Stockfish, a card must not judge a position. Cards about material or a missed piece were misleading in 39 of 303 real games.
- The Lichess tab is called "Review", or «Разбор»: five tabs leave little room, so don't lengthen it, and the narrowest columns show a flag instead. Once it's there, it stays. If Lichess is busy, takes over ten seconds or the game can't be read, the card links to the website instead of going away.
- Show that a game is being read only when the background script says that Stockfish starts (`POSTGAME_READING`), on both sites. A card used to open after a four-move game (`SHORTEST_GAME` is ten half-moves), and go away again. On Lichess that's once its export arrives, usually within a quarter of a second. Until then the panel stays as it was, because nothing is being read yet and "Starting Stockfish" isn't true.
- **Stockfish reads a game once.** Its last ten cards are kept (`kept-cards.js`) for the analysis page and for reloads, where the same game used to be read again. They're in `chrome.storage.session`: in memory only, and cleared by Chrome when the browser closes and when the extension is updated, so a card never outlives the version that made it. The key has the moves as well as the game's number, because on Chess.com the number comes from the address, not from the board. Cards made without Stockfish aren't kept, so the next view tries again.
- **A missed checkmate doesn't wait for Stockfish** (`createSettledCard`): the player's own always, and the opponent's unless the player lost. The rules of chess prove it, and nothing that Stockfish finds could take its place. Its link still says `card=stockfish`, as it did when Stockfish read the game first, so the website's counts stay comparable and `card=rules` keeps meaning that Stockfish was needed and didn't finish.
- On Chess.com, a closed panel stays closed after a game, and the card shows beside it (`FloatingCard.jsx`), because players who closed the panel would hardly notice it otherwise. Its cross closes only that card, which stays at the top of the panel. Closing the panel closes the card too, even if it was beside the panel before: the player has just seen it at the top of the panel, and closing the panel should always leave the page clear. The user asked for the card to come back, then preferred this one rule (28 December 2026). Nothing is saved, so the card is there again after the next game or a reload: the user wants it to show every time (27 December 2026).
- After a game, Chess.com's ad can cover the middle of the open panel's strip: it did in windows 1280, 1366 and 1440px wide, and not from 1536px (December 2026). So the arrow moves to the top, but only while something covers its usual place (`useSparePlace.js`): always at the top after a game, it looked like a mistake to the user, who blocks ads. Chrome itself says what's covered (`trackVisibility`), so nothing depends on Chess.com's names for the ad. While a dialog covers the whole page, the arrow stays where it is, or players would see it jump behind the dialog.
- The strip of a closed panel looks the same with the card and without it, so that players recognise the extension. Don't give it a second look, such as a tab with the card's title: the card already says it.
- That card covers none of Chess.com's buttons in the normal layout, Theatre and Focus modes, from 1280px wide. Lower down, it would cover the ones that step through the moves. Up to 1350px, it leaves out its board, or Chess.com's ad would cover part of it.
- On Lichess, the card has two layouts, and `card-fit.js` picks one. From a 345px column, the title and text go beside the board: that's what the longest Russian words in a headline need. In narrower columns, and for words too long to fit there (`fits-beside-the-board.js`), the title goes above a smaller board. Lichess's column is 250 to 350px wide on a computer, so both are common: look at a change in both, with and without the "Rate us" line, which takes height from the board.
- Beside the board, the title and text are centred as one block, while the card loads too. The user noticed when they weren't (27 December 2026): with half the board's height each, the gap between them was centred, so a long text hung below the board. In `postgame.css`, only the empty row above the button may take spare height (`1fr`), because any in the board's rows moves the text off centre on Lichess. `longest-phrases.spec.js` checks every card.
- The card has to fit its longest text in both languages: `longest-phrases.spec.js` checks every kind of card, with the real games in `tests/e2e/data/finished-games.json`. When adding a kind, add a game for it there. Then, and after changing a card's words, run `npx vitest run card-texts -u`: it writes the texts that the browser tests measure, in `tests/e2e/data/card-texts`.
- The card and the website draw the board in the player's own colours (`read-board-colours.js`). Neither site gives the theme a name that both share: Chess.com's image addresses hold random IDs. So the extension samples a light and a dark square from the board's own image, and falls back to the site's default, which is green on Chess.com and brown on Lichess. Don't copy the player's pieces: Chess.com's aren't free to use, and many of Lichess's forbid commercial use.

### "Rate us" and "Report a problem"

These links show under every card after a player's first five games, until they click the cross (`rating-request.js`). A game counts once, however often its card is shown, so the numbers of the counted games are kept with the count. Only the card beside a closed panel on Chess.com leaves them out, because it has a cross of its own, and two were confusing. The user asked for as little friction as possible, and for nothing cleverer than that (22 December 2026): no dialog, no stars of our own, no waiting for a win, and no hiding the line when a link is clicked or after some time.

- Both links are always there together, with the same words for everyone. Don't send happy players to the reviews and unhappy ones elsewhere, and don't offer anything for a rating: the store's policies forbid manipulating ratings.
- It's in `chrome.storage.sync`, so closing it on one computer closes it on the others. Nothing is sent, so nobody knows how many clicked: compare the store's ratings instead.
- "Report a problem" opens the store's support page, not GitHub, where players would need an account. The user turned on the store's support hub on 22 December 2026 (**Settings**, **Item support**, in the dashboard). The page still sends players on to GitHub's issues until a release goes out with the listing's support URL removed.
- To see it, run `chrome.storage.sync.set({ ratingRequest: { games: 5 } })` in the extension's service worker, then finish a game.

### How the sites mark the end of a game

Checked in December 2026:

- **Chess.com:** the board gets the result, and the card is for games where one of the names is the signed-in player's, so it also shows after a reload. The address can change to `/live/game/<id>` once the page has loaded.
- **Chess.com's times** don't include a move that was never made, such as the think before resigning or running out of time.
- **Lichess after a reload** shows its players the usual game page again, without `playing` on the `body`, so the whole panel comes back there. Everyone else, and the players at the short address or `/game/<id>/white`, get an analysis page, where a player's card goes under the game's details (`LichessFinishedGame.jsx`). Nothing limits its height there. Lichess removes the space above the chat on that page, so the card adds its own below it. `test:e2e:sites` opens that page with a public game.
- **Lichess's addresses** are `/game/<id>` for players and watchers alike, with the ID in the first 8 characters. The older `/<id>` still works (`getLichessGameId`). Test both: the card was once missing on every game, because the tests only used the older one.
- **Lichess's export of a finished game** can be read at once: Lichess saves the game before it tells the players (`Finisher.scala` in `lichess-org/lila`, and two real games, December 2026). If it still says "started", Cloudflare and the browser keep that answer for ten seconds, so ask again at an address of its own.
- **Lichess:** `.result-wrap .result` appears without a reload, and is empty for an aborted game. Its game export has one more clock than moves when the clock was running at the end.
