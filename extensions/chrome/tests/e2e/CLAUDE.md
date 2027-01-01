# The extension's e2e tests

The pages in `pages` copy the sites' base styles. If a site changes, update the copy first, then fix what breaks. `fixtures.js` has the browser and the mock API, `games.js` opens and finishes games, `chesscom-board.js` stands in for Chess.com's board, for the unit tests too, and `measure.js` measures. `tests/analytics.js` makes the API's answers, for the unit tests too.

- To run one test in Docker, build first and name it: `npx vite build && node scripts/e2e-docker.mjs lichess.spec --grep "<title>"`, adding `--update-snapshots` to update its baselines. `scripts/e2e-docker.mjs` neither builds nor leaves out the `@live`, `@timing` and `@sites` tests on its own.
- A pull request's checks leave out `live.spec.js`, so after changing a text or a number that it reads, run `gh workflow run live.yml --ref <branch>`. Otherwise the nightly run finds it, or an API deploy's smoke test.
- The mock API answers in every tab of the browser. The copies of the sites' pages come with the `page` fixture, so a test that only takes `context` opens the real sites.
- Playwright's routes turn Chromium's HTTP cache off, so nothing here shows that the browser reuses the API's answers for 30 seconds. `timing.spec.js` depends on that, because it opens the same opponent three times: without a route, two of the three would take no time.
- It answers with an empty player until the test sets `api.userAnalytics`, for example to `createAnalytics()`. Without that, the panel shows no insights.
- Never start two Playwright runs in the same folder at once: the second one empties `test-results`, and the first fails for no real reason.
- Every test game has the same number, so finishing the same moves twice in one test shows the card that was kept from the first time, without Stockfish. Opening a finished Lichess game again shows it whatever the moves are, if the side and the language are the same. `answerAnalysisWith` forgets the kept cards, so that a new answer shows.
- Run a new test with `--repeat-each 2` to catch flakiness. Before removing one, break the code that it protects, and see another test fail.
- The panels animate when data arrives and when the tab changes. A test that measures positions or sizes must call `page.emulateMedia({ reducedMotion: "reduce" })` first; screenshot assertions already stop animations.
- The Lichess page here has a 340px column, which is too narrow for the card's title to go beside the board. Pass `width: LICHESS_WIDEST_COLUMN` to test that layout.
- An outline has the same headings, labels and classes as the insights, so a test can't wait for those. Wait for `loadedPanel`, which looks for the ratings.
- Signed out, the Lichess panel sends no requests at all, so a test that expects no request must sign in first with `setLichessAccessToken`.
- `chrome.runtime.reload()` leaves the extension off here, because Chromium only turns it on again in developer mode. So use `updateExtension` for an update, and `turnOffExtension` for the other.
- Each test loads a copy of the build with only one language in it, set with `test.use({ extensionLanguage: "ru" })`, because Chromium on macOS ignores language flags.
- After a game with the Chess.com panel closed, the page has the card twice: beside the panel, and in the panel, out of sight. Name the one you mean, `.ca_chesscom__floating-card` or `.ca_chesscom__postgame`.
- To run the tests in an older Chromium, set `OLDER_CHROMIUM` to its program: `OLDER_CHROMIUM=<folder>/chrome-mac/Chromium.app/Contents/MacOS/Chromium npm run test:e2e:native`, which leaves out the pictures. All of them should pass there, apart from the Russian one that wraps on every Mac. The website's browser tests take it too. Playwright still serves its old builds: `https://cdn.playwright.dev/builds/chromium/1041/chromium-mac-arm64.zip` is Chromium 109, and `1055` is 112. Without the pictures, no test notices a colour that's gone, so take a screenshot and look at it.
- `longest-phrases.spec.js` widens the text to match the sites' fonts, which are wider than the ones here.
- Judge `longest-phrases.spec.js` by its run in Docker: with macOS's fonts, the Russian number of positions wraps on Lichess while the game is read. Its longest tests take half of their 30 seconds even on a free computer, so if they time out, add `--workers 4`.

Screenshots:

- Baselines can't be merged by hand. On a merge conflict in them, take either side, run `npm run test:e2e:update-snapshots`, and look at the changed images.
- Playwright forgives small colour differences (`threshold` is 0.2), so a screenshot can pass after a colour changed, and then `--update-snapshots` leaves it as it was. After changing colours, use `--update-snapshots=all` for those tests. A board going from blue to brown slipped through.
- Pictures of outlines pass `SEES_FAINT_COLOURS`, because the default misses their colours. Do the same for new pictures with faint colours.
- `hero.png` in `readme-images.spec.js` sometimes fails once and passes when tried again. The cause isn't known.
- `store-screenshots.spec.js` and `readme-images.spec.js` make the published pictures. The `update-pictures` skill has the rules for how they look.
