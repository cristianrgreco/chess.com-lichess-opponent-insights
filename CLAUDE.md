# CLAUDE.md

Keep this file and the skills in `.claude/skills` up to date as you work. When you find something the next session would need, such as a rule, a trap or a better way to check a change, add it in the same pull request. Correct anything that turns out to be wrong.

## Node

Use Node 26, as `.nvmrc` says. `api/`, `extensions/chrome/`, `insights/` and `site/` each have their own `package.json`: run npm inside them. The shell's default `node` may be older, so check `node -v` before running npm: `engines` requires 26, and another npm version can rewrite `package-lock.json`.

## Comments

Don't add comments: code, JSDoc, config files, workflows or test fixtures. The codebase has almost none, and new code should match by explaining itself through naming and structure. Directives that change behaviour, such as `#!/usr/bin/env node` and `// @vitest-environment node`, are fine.

## ESLint

`npm run lint` must pass in `api/`, `extensions/chrome/`, `insights/` and `site/`.

Fix violations the way the rule intends, following current best practice. For the React hooks rules, follow the React docs: derive state rather than setting it in an effect, call callback props from effects through `useEffectEvent`, and reset a component's state with a `key`.

Never silence a rule without the user's confirmation. That includes `eslint-disable` comments, turning a rule off or loosening its options, and ignoring files. Raise it with the user first, explaining why the best-practice fix doesn't apply.

## Public repo

Everything here is public, including pull requests, CI logs and CI artifacts. Never commit or post tokens, where they are stored, the AWS account ID, or usage and user figures. Build ARNs in `serverless.yml` from `${AWS::AccountId}` and the other pseudo parameters.

Playwright traces record request headers. Any test that uses the real `LICHESS_PAT` must set `trace: "off"`, because CI uploads traces when a live test fails.

`PRIVACY.md` is the privacy policy that the Chrome Web Store listing links to. When a change affects what the extension stores or sends, or what the API logs, update it, the website's own privacy page (the `privacy_` texts in `site/src/text`) and the README's privacy section in the same pull request, and tell the user if the data disclosures in the store dashboard need to change too. A policy isn't enough for sending anything new from the browser: the store also requires the player's consent inside the extension (question 10 of its User Data FAQ), so raise it with the user first.

## Setup done by hand

Anything that has to be done by hand outside the repo, even once, goes in the package's setup docs in the same pull request: a command, a dashboard setting, a secret, an email to confirm. Otherwise nobody can set the project up again, or tell what was done.

- Put it in its place among the setup steps, even if the feature is explained elsewhere: "Setting up AWS from scratch" in `api/DEPLOYING.md`, "First-time setup" in `site/DEPLOYING.md`, or "Recreating it" in `extensions/chrome/RELEASING.md`. On 22 December 2026 the command that turns the alarms on was only under the costs, so following the setup would have left them off.
- Say what shows that it worked.
- Before giving the user a command to run or a setting to change, check that it's in those docs.

## Other services

Before telling the user that a service such as the Chrome Web Store, GitHub, AWS, Chess.com or Lichess can't do something, or how it behaves, check its current docs, try it where that's safe, and look at how others do it. Say what you checked and when, and say so when the docs don't cover it.

Before proposing to remove or replace something that players use, find out why it's there: look in this file, the READMEs, and the pull request that added it (`git log -S'<name>'`). If the reason isn't written down, ask the user, then write it here. On 22 December 2026 Claude proposed dropping the Lichess sign-in without saying that it's there for Lichess's limits, and the user had to point it out.

## Chrome extension

The panels are ordinary elements in the Chess.com and Lichess pages, so the sites' own styles apply to them:

- Chess.com sets sizes on bare elements such as `p`, `ul` and `h2`. The reset at the top of `src/shared/panel.css` undoes this, so add any new element type to it.
- Both sites use wider fonts than the e2e pages do, most of all in Russian, and the Lichess side column can be as narrow as 212px. Leave room around text.
- The e2e pages in `tests/e2e/pages` copy the sites' base styles. If a site changes, update the copy first, then fix what breaks.

Both sites are translated into many languages, including their placeholders, page titles and game types. Recognise pages and read data from what isn't translated, such as URLs, classes, `data-` attributes and the clock, never from words or lists of words. When changing page scraping, add a unit test with the page in another language.

Not every opponent is a player whose games can be looked up. Looking up the wrong name is worse than showing nothing, because the panel then shows someone else's games as if they were the opponent's:

- **Chess.com bots** look like players: the page shows the bot's display name, such as "Grook" or "Gotham Chess", where the username goes, with a country flag. Many one-word bot names are also real accounts. Only the path tells them apart: bot games are at `/game/computer/<id>`, and the panel does nothing there.
- **Chess.com guests** are `Guest` and digits, with no flag. The panel does nothing for them.
- **Chess.com's placeholder** shows while it looks for an opponent: "Opponent" in the page's language, with no flag. The panel waits for the real name.
- **Anything else on Chess.com** that can't be a username (letters, digits, `_` and `-`) isn't looked up either.
- **Lichess** gives the username in the profile link's `href`, so the panel never reads a display name. Lichess bots are accounts with the BOT title and real games, so they're looked up like players. An opponent without a profile link isn't looked up.

Keep the unit and e2e tests for each of these passing when changing how the panels find the opponent, and add one for any new kind. `test:e2e:sites` only opens a game between players, so check bot games as the `check-real-sites` skill describes. In production, a real player's 400 or 404 for a name that isn't a username usually means a new kind of opponent has got through.

The panels sit next to a game in progress:

- They must read at a glance. Animations that reveal data are short and run once, data never waits for an animation, and `prefers-reduced-motion` stops them all (at the end of `src/shared/panel.css`).
- On Lichess, each bar is a stack of the board's squares with all but one faded out. See-through colours, such as the greys, look lighter while stacked, so those squares fade as they move. Don't make the greys opaque instead: the bars would lose contrast in the transparent theme.
- Colours come from the sites' CSS variables, so every theme works: light and dark on Chess.com, and light, dark and transparent on Lichess. Keep text contrast accessible.
- The Chess.com panel fits a window 720px tall without scrolling.
- The Chess.com panel covers part of the site's sidebar, with the moves, the chat and the draw and resign buttons, on most screens. So it opens when the data arrives, then stays open or closed as the player left it, in later games too (`src/chesscom/hooks/usePanelOpen.js`). It never closes by itself, because nobody can say how long reading takes. The choice is in `chrome.storage.local`, not `sync`, so closing it on a laptop doesn't close it on a bigger screen.
- Chess.com's sidebar sits further right for players without ads, so the panel covers more of it: 43% at 1920×1080, against 12% with ads. To see that layout signed out, remove the `with-und` class from the page's `body`.
- Keep the two sites' panels consistent with each other.
- When there's nothing useful to show, such as for a guest or an unsupported game type, show nothing rather than adding a message.

Text has to fit at its longest, not only with the test data:

- Phrases and labels stay on one line in every column width. Only the sign-in and error texts may wrap.
- Opening names can be any length, so they end in an ellipsis, with the full name in `title`.
- `tests/e2e/longest-phrases.spec.js` checks every text in the panels, in both languages and every column width, for opponents that bring out the longest phrases. It widens the text to match the sites' fonts. When adding a phrase, make sure one of its `OPPONENTS` shows the longest form.
- Choose shorter wording before changing the layout. Where Russian still needs more room, give it some with `RESULTS_TEXT_WIDTHS` on Lichess and `:lang(ru)` in the CSS on Chess.com.

All text is in `_locales/en/messages.json` and `_locales/ru/messages.json`, and is read with `t` and `tCount` from `src/shared/i18n.js`:

- Add every message to both languages. Messages that count something need each plural form the language uses: `_one` and `_other` in English, `_one`, `_few` and `_many` in Russian.
- `_one` isn't only for 1: in Russian it also covers 21, 31 and so on. Use a separate message for text about exactly one game.
- Chrome picks the language of the browser, not of the site. Browsers in any other language get English.
- Take Russian chess terms from the sites instead of translating them: Lichess's are in `translation/dest/*/ru-RU.xml` in the `lichess-org/lila` repo, and Chess.com's are in `window.chesscom_translations` on any `chess.com/ru` page. Avoid words for the endgame ("эндшпиль", "окончание") when talking about how a game ended. Say "соперник" for the opponent.
- The store takes the extension's name and short description from these messages. The full description for each language is in `extensions/chrome/store/<language>/description.txt`.
- Opening names come from the sites in English. `src/shared/opening-families/ru.json` translates the main name, such as "Sicilian Defense", and the variation stays in English. Only add names that Chess.com's Russian openings page (`chess.com/ru/openings`) or Russian Wikipedia uses, and leave the rest in English, as Chess.com does. Lichess doesn't translate opening names.
- The e2e tests load a copy of the build with only one language in it, set with `test.use({ extensionLanguage: "ru" })`, because Chromium on macOS ignores language flags.

What the panels say is for a glance, by players of any level, so it has to be about right rather than proven. Naming the opponent's strong or weak opening is a hint, kept on purpose: an opening 26 points better or worse than their average was 3 points better or worse in their next 64 games (6 under 1000, 1 above), and stricter rules only made it rare.

It also has to say something about this opponent. Half of all bullet losses on Lichess are on time, so a share that's remarkable in rapid is normal in bullet. "Can be beaten on time" has a threshold for each game type (`NOTABLE_SHARE_OF_LOSSES_ON_TIME` in `insights.js`), set so that it shows for about a third of players or fewer.

The results board has 64 squares, so the API looks up 64 games (`NUMBER_OF_GAMES`, once for each site). Change them together. The board groups the games by result, wins first, then draws, then losses, like the list beside it. Version 1.7 showed them in the order they were played, from the API's `games.results`, but that looked like noise at a glance. Later versions don't read that field.

A square stands for one game, and only the results board has them. Openings and endings are proportions, drawn as bars: every opening's bar has the same width, split into wins, draws and losses, and an ending's bar is as long as its percentage. Don't go back to a square for each game there. The squares shrank when there were many, so their size looked as if it meant something.

The clock has ten columns, one for each tenth of the clock, as tall as the typical (median) time per move there. The slowest is highlighted and labelled, and is the one that the insight names, so both take it from `isSlowest` in `summary.js`. Columns with few moves are faint and can't be the slowest, unless all of them have few. It replaced a grid of shaded squares for how often moves were long or instant, which hardly showed anything about a fast player.

On Lichess, the 64 squares of the board turn into the bars and columns when the tab changes. Every game's square moves to its bar, and then all but one of each bar fade out (`merged` in `tile-layouts.js`).

While the games load, each tab and section shows its own outline: the text that's already known, and pale shapes where the rest will go. "Looking up their games" takes the place of the insight. It replaced a knight made of squares, which didn't look like any tab.

- Nothing moves when the games arrive, unless the opponent has fewer rows than the outline, such as three openings. Then, on Chess.com, what's below slides up from where the outline had it (`ca_settle`), but only if the panel was already open while they loaded (`openWhileLoading`): for the first opponent on a page it opens when the games arrive. `--ca-outline-height` has to match the outline's rows. When changing a view, change its outline too: the `outline…` functions in `tile-layouts.js` on Lichess, and `InsightsOutline.jsx` on Chess.com. The tests named "nothing moves" compare the two.
- The outline has the usual number of rows, checked on real players in December 2026: six openings on Chess.com, as most players have at least that many, and four ways to end a game, as most have some under "Other".
- The shapes are grey and the clock's columns are equally tall, so they can't be read as data.
- The outline has the same headings, labels and classes as the insights, so a test can't wait for those. Wait for `loadedPanel`, which looks for the ratings.

The e2e tests:

- Screenshot baselines can't be merged by hand. On a merge conflict in them, take either side, run `npm run test:e2e:update-snapshots`, and look at the changed images.
- Playwright forgives small colour differences (`threshold` is 0.2), so a screenshot can pass after a colour changed, and then `--update-snapshots` leaves it as it was. After changing colours, use `--update-snapshots=all` for those tests. A board going from blue to brown slipped through.
- Set `CI=1` for a run that nobody watches. Without it, a failure leaves Playwright serving its report, so the command never ends.
- Never start two Playwright runs in the same folder at once: the second one empties `test-results`, and the first fails for no real reason.
- To run one test in Docker, build first and name it: `npx vite build && node scripts/e2e-docker.mjs lichess.spec --grep "<title>"`, adding `--update-snapshots` to update its baselines. `scripts/e2e-docker.mjs` neither builds nor leaves out the `@live`, `@timing` and `@sites` tests on its own.
- The panels animate when data arrives and when the tab changes. A test that measures positions or sizes must call `page.emulateMedia({ reducedMotion: "reduce" })` first; screenshot assertions already stop animations. Run a new test with `--repeat-each 2` to catch flakiness.
- Signed out, the Lichess panel sends no requests at all, so a test that expects no request must sign in first with `setLichessAccessToken`. Check that a new regression test fails without the fix.
- `@playwright/test` is pinned to an exact version, because the tests run in the Playwright Docker image of that version. Before bumping it, check that `mcr.microsoft.com/playwright:v<version>-noble` has been published.

The store listing is in `extensions/chrome/store`: a description and screenshots for each language, and a promo tile. The store screenshot e2e test makes the images. The five screenshots are scenes made of the real interface, enlarged and set flat under a headline, because the store shows them at half size and the user found plain annotated ones amateurish. Keep them flat: the user found tilted boards and skewed pictures cheap (21 December 2026). Headlines use the website's heading style, not a wide one, and the website appears at its real size, cropped, because the store shows the images at 1280 by 800 and anything shrunk looks soft. The words are in `tests/e2e/store-texts.js` and the scenes in `store-scenes.js`. They use the website's teal, not the green that Chess.com uses. The pieces of the website come from `tests/e2e/pages/website`, which only `npm run store-pictures` in `site/` remakes, so run it, after a build, when the game page or the games list changes, and then make the scenes again. When a change adds, removes or renames a feature, update every language's `description.txt` in the same pull request. The store API can't upload the listing: see the `release-with-store-listing` skill.

The repo's `README.md` shows the same features, so update it along with the descriptions. Its images are in `extensions/chrome/readme`, made by `tests/e2e/readme-images.spec.js` at twice the size so that they're sharp on GitHub, and two whole pages. The website's home page uses the Chess.com one. They aren't in `store`, because any change there marks the next release as having a store listing to upload. `chrome-web-store-badge.png` is Google's: its [rules](https://developer.chrome.com/docs/webstore/branding) allow only resizing it, and it must link to the store page.

When a change alters how the panels look, update everything that shows them in the same pull request:

- `npm run test:e2e:update-snapshots` remakes the baselines, the store screenshots and the README images. Look at every image that changed, and at those that didn't but should have.
- Nothing remakes what's drawn or written by hand: the small pictures on the Lichess sign-in screen (`PREVIEW_PICTURES` in `tile-layouts.js`), the promo tile (`tests/e2e/pages/promo-tile.html`), the README's text and the `alt` of its images, and the store descriptions. Check each one.
- The repo's social preview, the picture that links to the repo show, is a copy of `hero.png`. Only the user can replace it, by hand: GitHub's docs describe no other way, and its API can only read it (checked on 19 December 2026). When `hero.png` changes, say so in the pull request. Once it's merged, ask the user to upload the new one from `main`, in the repo's **Settings**, under **Social preview**. It has to stay under 1 MB. It's out of date when these two differ:

  ```bash
  curl -sL "$(gh api graphql -F owner='{owner}' -F name='{repo}' -f query='query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { openGraphImageUrl } }' -q .data.repository.openGraphImageUrl)" | shasum
  git show origin/main:extensions/chrome/readme/hero.png | shasum
  ```

## After a game: the card and the website

Both ship as soon as they're merged and released: the user decided on 21 December 2026 that nothing is gated, because everything is tested locally first. The website goes live before the extension that links to it. The website is called Chess Game Insights, at chessgameinsights.com, which the user bought on 21 December 2026. The extension keeps its own name, because it's about opponents and the website is about the player's own games. The website's name leaves out Chess.com and Lichess, but its title and description say that it works with them, because that's what people search for.

- **`insights/`** explains a finished game. It returns facts, never sentences, and the extension and the website each write their own text in English and Russian. Its README says how it's tested.
- **`site/`** is the website. It runs Stockfish in the browser, only ever on finished games. The user found it scary to watch it analyse each game (21 December 2026), then asked for patterns without a click: so it reads in the background, showing its progress in a small card at the bottom of the page and on each row still to come ("Analysing…", "Waiting"), with no pause, since it stops when the tab is hidden. The user found shimmering placeholders made a minute's reading feel slow, and asked for the card and the row states instead (21 December 2026). A row only dims, with an eye on its board, once the player has opened that game, as the user asked later that day. The eye becomes a check when the game has nothing left to teach (`isAllLearned`). That's enough: don't add counts such as "2 of 5", or a filter, because they would make the list look like homework.
- **The card** in the extension shows the one thing most worth knowing about the game, from Stockfish, and links to the website. The address is in `extensions/chrome/.env`. If Chrome updates the extension while a game page is open, that page can't reach the background script any more, so everything the card asks for has to fail quietly (`canRequestCards`).

How we know that it works: the website counts visits, ratings in bands of 200, which parts get used, cards opened, analysis times, errors, and answers to "Was this useful?", through `receiveReport` in `site/server`. The `review-usage` skill turns that into what works and what to change. There's no ID in any of it, on purpose. All 10 free metrics are taken, so anything new belongs in the logs. The user decided on 21 December 2026 not to release without this. The extension itself reports nothing, because the store requires opt-in consent for that, so nobody sees a card that never appeared. The card's link says whether Stockfish had read the game (`&card=`), which shows how often it falls back to facts.

**"Rate us" and "Report a problem"** show under every card after a player's first five games, until they click the cross (`rating-request.js`). The user asked for as little friction as possible, and for nothing cleverer than that (22 December 2026): no dialog, no stars of our own, no waiting for a win, and no hiding the line when a link is clicked or after some time.

- Both links are always there together, with the same words for everyone. Don't send happy players to the reviews and unhappy ones elsewhere, and don't offer anything for a rating: the store's policies forbid manipulating ratings.
- It's in `chrome.storage.sync`, so closing it on one computer closes it on the others. Nothing is sent, so nobody knows how many clicked: compare the store's ratings instead.
- "Report a problem" opens the store's support page, not GitHub, where players would need an account. The user turned on the store's support hub on 22 December 2026 (**Settings**, **Item support**, in the dashboard). The page still sends players on to GitHub's issues until a release goes out with the listing's support URL removed.
- To see it, run `chrome.storage.sync.set({ ratingRequest: { games: 5 } })` in the extension's service worker, then finish a game.

Rules that shape it:

- **The engine only ever reads finished games**, even unseen or on a server. Chess.com's fair play policy says "Do not perform any automated analysis or 'blunder checking' of your games in progress", and that it can detect such tools, so players could lose their accounts. The background script opens `src/offscreen` only for a finished game, and closes it once no card is being read. Each tab looks after its own game: its analysis stops (`STOP_POSTGAME_ANALYSIS`) when the next game starts in that tab, or when the page goes away, and the card then shows only facts, from `findFact`. Tabs don't affect each other. They did until 22 December 2026: a game in any tab kept the engine off, and closing one tab took Stockfish away from every other card, so the user had that removed. The policy also bans tools "that analyze positions during play" without saying whether that covers a finished game while another is on, and the user was told so. `postgame.spec.js` checks this.
- The user decided on 20 December 2026 that the engine may run in the extension after a game. Chess.com's page about its API tells extensions not to provide "engine analysis, move suggestions, automation, or anything else that could violate our Fair Play Policy". That policy is about games in progress, but the page makes no exception for finished games, so it's a grey area. The user was told so again on 21 December 2026, and chose to ship it.
- The card and the website use the same analysis and the same text (`site/src/text`). To be ready in about 2 seconds, the card only works out the game's story (`onlyTheStory`), and its link names the move it talked about (`&move=`), so the website opens there even when its fuller analysis tells the story differently. `choose-card.js` picks what the card says, and the outline shows the engine's progress while it reads. If the engine can't start or takes over 30 seconds, the card falls back to `findFact`: a missed mate in one, the clocks, or a plain "What decided it?". Without Stockfish, a card must not judge a position. Cards about material or a missed piece were misleading in 39 of 303 real games, mostly "Holding on until move N", so they were removed or now need the engine.
- The turning point never changes once it's shown. `analyseGame` checks the closest rival move too before naming one, in the same way for the card, the games list and the game's page, so they always agree. Don't retell the story later.
- Wrong insights are worse than none. A reason is only given when two searches agree, or a third, deeper one settles it. To check a change, see "Checking on new games" in the insights' README.
- When the board takes moves, it says so: a teal frame, "Your turn" on the card, and words on the board that fade after two seconds. A move is marked with a check or a cross as well as a colour.
- The website's surfaces are neutral greys. Teal is only for what to press, good moves and where you are: the user found it tiring when everything was tinted (21 December 2026).
- Arrows are each site's own, in colour and shape (`ARROWS` in `site/src/board-colours.js`), because players are used to them. They were read from Chess.com's board and Lichess's chessground on 21 December 2026. The user didn't like an outline or a shadow around them.
- Never hint that an opponent cheated. Lichess forbids it in public, and playing better than usual doesn't show it.
- When the player found the best answer to a slip, say so ("You took your chance") rather than sending them to look for it.
- The Lichess tab is called "Review", or «Разбор»: five tabs leave little room, so don't lengthen it. Once it's there, it stays. If Lichess is busy or the game can't be read, the card links to the website instead of going away.
- "Show a better move" is the main button, and "Try it yourself" comes second: the user pointed out on 21 December 2026 that players who knew the better move would have played it. Links that go somewhere else say where ("Back to 13.Qa4"), and there's only ever one. A key move's card has no link back to the turning point, because the user found "See the turning point" confusing (21 December 2026): the game opens on it, and its row in the list goes back to it. Move names in buttons light up their square on hover, like those in sentences.
- A better move has to stand up to the obvious objection. The site shows its line until the captures are over, so it never stops in the middle of an exchange or before a sacrifice pays off, and offers "What if" for the most tempting capture against it (`findObjection`). The user asked about both on 21 December 2026.
- Nothing shows during a game. If the moves don't replay, or it isn't clear that the game was the player's own, show no card.

The card and the website draw the board in the player's own colours (`read-board-colours.js`). Neither site gives the theme a name that both share: Chess.com's image addresses hold random IDs. So the extension samples a light and a dark square from the board's own image, and falls back to the site's default, which is green on Chess.com and brown on Lichess. Don't copy the player's pieces: Chess.com's aren't free to use, and many of Lichess's forbid commercial use.

How the sites mark the end of a game, checked in December 2026:

- **Chess.com:** `.result-row .game-result` has the result. The link in its window says how the game ended, after the `#`, in every language. `.game-over-modal-header-whiteWon` and `blackWon` are left out when the player won. Resign and draw buttons are only there for players, which is how `finished-game.js` tells your game from one you're watching. We read that in Chess.com's own code, but haven't seen it signed in yet.
- **Chess.com's times** don't include a move that was never made, such as the think before resigning or running out of time. `inferTimeControl` allows for that.
- **After a reload**, Chess.com's page doesn't say whose game it was when you lost. So the extension remembers the player's name from the last game it saw them finish (`own-username.js`), and shows the card on their finished games. The address can change to `/live/game/<id>` once the page has loaded. Lichess shows its players the usual game page again, without `playing` on the `body`, so the whole panel comes back there. Everyone else, and the players at the short address, get an analysis page, where a player's card goes under the game's details (`LichessFinishedGame.jsx`). That one is only checked against Lichess's source, because it shows automated browsers a bot check.
- **Lichess's addresses** are `/game/<id>` for players and watchers alike, with the ID in the first 8 characters. They were `/<id>` before, and both still work (`getLichessGameId`). The card was missing on every game until this was fixed, because the tests used the old address.
- **Lichess:** `.result-wrap .result` appears without a reload, and is empty for an aborted game. Its game export has one more clock than moves when the clock was running at the end.
- A card has to fit its longest text in both languages: `longest-phrases.spec.js` checks every kind of card, with the real games in `tests/e2e/data/finished-games.json`. When adding a kind, add a game for it there.

Merging to `main` hosts the website: see `site/DEPLOYING.md`. There's no switch, as the user decided on 21 December 2026, because everything can be checked locally first. It has to stay within CloudFront's free allowance, and the bucket's name, which the deploy job masks, never appears in a log.

The extension ships code and text from `insights/` and `site/`, so a file there that it starts to use has to be in the `pre-include` paths of `.github/release-drafter.yml`.

## API

Check any change to what the API asks Lichess or Chess.com for against the real site, with the live tests or a script, before merging: merging deploys it. Mocks only show what you expect. For example, Lichess's game export is one streamed response that can hold more games than asked for: asking for 64 streams 90. `fetchGames` stops reading at the 64th game.

Pull requests don't run the live tests. To run them with CI's Lichess token, push the branch and run `gh workflow run live.yml --ref <branch>`, then find the run with `gh run list --workflow live.yml --branch <branch> --limit 1`. The API job tests the branch's own code against the real sites. The deployed-API test and the extension's live tests call the deployed API, so they fail on anything that isn't deployed yet. Locally, a password manager's CLI waits for the user to approve reading the token and gives up after about a minute, so warn them before running it.

Both sites limit how much we can ask for, and all our players share the API's addresses. Read the limits again before changing who sends a request, how many go at once, or whether a token goes with it. On 22 December 2026 they were:

- **Lichess** counts game exports by account when a token is sent, 3 at once, and by IP address when it isn't, 2 at once (`download` in `Limiters.scala`, in `lichess-org/lila`). So the sign-in gives each player their own limit. That's new: the code changed on 22 December 2026 (commit `199482d8`), and until then an address could only have 2 at once whether or not a token was sent. We only read the code, so we don't know when it reached lichess.org. It sends 30 games a second with a token and 25 without. Its API docs ask for one request at a time, and for a minute's wait after a 429.
- **Chess.com** needs no sign-in, and has no token to send. Requests sent one after another are unlimited, but any sent in parallel may get a 429, and unusual activity can get the app blocked ("Rate Limiting" in its [API docs](https://www.chess.com/news/view/published-data-api)).

The live tests in CI share one Lichess token across jobs that run in parallel, so they can make each other slow. Compare timings across runs before blaming a change. Lichess also slows exports from IP addresses it takes for proxies, which some Lambda containers get: see the `check-production` skill.

Every request to the sites names the app and our website in its `User-Agent` (`upstream.js`). Lichess's API docs require one, and Chess.com uses the contact details in it to get in touch before blocking an app (both read on 22 December 2026).

The e2e tests can't show how the panels look on the live sites. After changing styles, layout or page scraping, use the `check-real-sites` skill. To open a build in the user's Brave for them to try, use the `try-in-brave` skill.

To see how production is doing after a deploy or release, use the `check-production` skill.

`api/github-deploy.yml` holds what deploys are allowed to do: the deploy role for GitHub Actions and the `chess-analytics-boundary` permissions boundary. CI doesn't deploy it. The user does, by hand, so a change to it has to be deployed before the pull request that needs it merges. The API and the website have a `serverless.yml` and a stack each, so either can be deployed without the other. The deploy role can only touch resources named `chess-analytics-prod-*` or `chess-analytics-site-prod-*`. Every IAM role or user in `serverless.yml` needs `chess-analytics-boundary` as its permissions boundary, and can do no more than the boundary allows. A new AWS service, or more access for the Lambda functions or the checks user, needs both changed first. Setting AWS up from scratch is in `api/DEPLOYING.md`.

Lichess gives players a default rating, usually 1500, at speeds they've never played. Check the number of games before counting it as a rating.

When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones.

Merging an API change deploys it at once, but a new extension version reaches players only after the store review, and older versions keep calling the API for days or longer. So:

- Update the reference in `api/README.md` when a parameter, a field or an error changes.
- Keep API changes additive. Remove or rename an endpoint or a field only once the version that stops using it is live and the logs show the old calls have stopped.
- New extension code must cope with a response that doesn't have a new field yet, because the extension's live tests run against the deployed API.
- Removing a resource from `serverless.yml` deletes it on the next deploy, data included. To see what a change to `serverless.yml` will do, package it on `main` and on your branch, and compare the `Resources` in `cloudformation-template-update-stack.json`. Packaging works offline with dummy credentials: `env -u AWS_PROFILE AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=x npx serverless package --stage prod --package <dir>`.

Metrics, the dashboard and costs (`api/DEPLOYING.md` has the prices and allowances):

- The user wants everything in AWS to stay in the free tier. CloudWatch gives 10 metrics of our own, 3 dashboards and 5 GB of logs a month. Check the current prices before adding any AWS service, and tell the user what it costs.
- Our metrics never have dimensions, because each combination of values is billed as another metric. Every metric is in `METRICS` in `api/src/core/metrics.js`, and a test fails at the eleventh. Anything with many values, such as usernames or versions, belongs in the logs.
- `api/dashboard.js` draws the dashboard, and a deploy replaces what was changed in the console. Links to it in the docs are fine, because they need a sign-in and have no account ID. Never share it publicly, and never paste a console address that starts with the account ID.
- Metrics must not name players, and what the API keeps has to match `PRIVACY.md`.
- Alarms email the user when a site's lookups or the website's visits stop for 24 hours, and when at least half of a site's lookups fail for 3 hours (`github-deploy.yml`, explained in `api/DEPLOYING.md`). They read `ChesscomLookupTime`, `LichessLookupTime`, `Visitors`, `ChesscomFailures` and `LichessFailures`, so a change that stops recording one of those, such as fetching a site's games in the browser, takes its alarm away too. Until December 2026 the Chess.com panel could disappear without anyone noticing, and most of the store's bad reviews are about that.

API Gateway ends a request after 29 seconds with a 504 that the extension can't read. `timeouts.deadlineMs` in `api/src/core/upstream.js` stays below that, and each upstream timeout below the deadline.

`fetchUserAnalytics` has 512 MB for the CPU that comes with it, not for the memory: Lambda gives CPU in proportion to memory, and in a test lookups took a quarter of the time they took with 128 MB. Low memory use is no reason to lower it.

## Pull requests, CI and releases

`main` only takes pull requests, merged by squashing. The jobs named `Test`, `Unit tests` and `E2E tests` must pass, so don't rename them, and don't limit which pull requests run their workflows: a required check from a workflow that never runs stays pending for ever.

Label pull requests that add or change features `enhancement`, so the next release is a minor version. Merging an API change deploys it, and publishing the draft release submits the extension to the store: leave both to the user. To release, follow the `release` skill, or `release-with-store-listing` when the draft release has store listing changes or adds a language.

Not every merge deploys. On `main`, each workflow only runs when the merge changes one of its `on.push.paths`, so a pull request that only touches the extension deploys nothing, unless it changes the picture that the website's home page uses, and one that only touches `api/README.md` does deploy. Before telling the user what a merge will do, compare `gh pr diff <number> --name-only` with those paths.

When the user says to merge:

1. Check that every check passed on the pull request's latest commit, and that `main` hasn't moved since they ran. If it has, merge `main` into the branch and wait for the checks again: two pull requests can each pass and still break `main` together, such as when one adds a screenshot of something the other changes.
2. Merge with `gh pr merge <number> --squash --match-head-commit <sha>`.
3. List what the merge started with `gh run list --commit <merge commit>`, and follow every run to the end. If the API workflow is there, that includes the deploy and its smoke test. If a run you expected is missing, find out why before reporting.
4. If the merge changed `extensions/chrome/readme/hero.png`, ask the user to upload it as the repo's social preview, as described under the store listing.

Release Drafter only counts pull requests that touch the `pre-include` paths in `.github/release-drafter.yml`. When adding a file or folder under `extensions/chrome` that ships in the extension or changes the store listing, add it there, or its pull requests won't reach the draft release.

Prefer an established action, such as Release Drafter or Dependabot, to custom workflow code or crons. Every job runs on the same pinned runner image. Keep runner and action versions the same everywhere, and when changing one, move them all to the latest stable version. Jobs that need write permission stay separate from the rest.

Workflow steps run in `extensions/chrome`, `api`, `insights` or `site` by default, which don't exist before `actions/checkout`, so a step before it needs `working-directory: .`. The release jobs only run against the store, so read a new step's first run closely.

The extension is opted in to the store's verified CRX uploads, so the store rejects anything not signed with the `CWS_SIGNING_KEY` secret. The release jobs sign `dist` with the runner image's Google Chrome (`--pack-extension`) and upload `dist.crx`, never a zip.

To try a job that only runs on `main`, push a temporary branch that removes the job's `if`, using its dry-run mode where it has one. Run it with `gh workflow run <workflow> --ref <branch>`, then delete the branch.

Dependabot opens security updates and monthly grouped version updates. Don't run `npm audit fix --force` in `extensions/chrome`: it downgrades `@crxjs/vite-plugin`. For an alert in a package we don't depend on directly, bump the package that brings it in, or wait for an upstream fix.
