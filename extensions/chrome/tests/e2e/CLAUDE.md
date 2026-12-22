# The extension's e2e tests

The pages in `pages` copy the sites' base styles. If a site changes, update the copy first, then fix what breaks.

- To run one test in Docker, build first and name it: `npx vite build && node scripts/e2e-docker.mjs lichess.spec --grep "<title>"`, adding `--update-snapshots` to update its baselines. `scripts/e2e-docker.mjs` neither builds nor leaves out the `@live`, `@timing` and `@sites` tests on its own.
- Never start two Playwright runs in the same folder at once: the second one empties `test-results`, and the first fails for no real reason.
- Run a new test with `--repeat-each 2` to catch flakiness.
- The panels animate when data arrives and when the tab changes. A test that measures positions or sizes must call `page.emulateMedia({ reducedMotion: "reduce" })` first; screenshot assertions already stop animations.
- An outline has the same headings, labels and classes as the insights, so a test can't wait for those. Wait for `loadedPanel`, which looks for the ratings.
- Signed out, the Lichess panel sends no requests at all, so a test that expects no request must sign in first with `setLichessAccessToken`.
- Each test loads a copy of the build with only one language in it, set with `test.use({ extensionLanguage: "ru" })`, because Chromium on macOS ignores language flags.
- `longest-phrases.spec.js` widens the text to match the sites' fonts, which are wider than the ones here.

Screenshots:

- Baselines can't be merged by hand. On a merge conflict in them, take either side, run `npm run test:e2e:update-snapshots`, and look at the changed images.
- Playwright forgives small colour differences (`threshold` is 0.2), so a screenshot can pass after a colour changed, and then `--update-snapshots` leaves it as it was. After changing colours, use `--update-snapshots=all` for those tests. A board going from blue to brown slipped through.
- `store-screenshots.spec.js` and `readme-images.spec.js` make the published pictures. The `update-pictures` skill has the rules for how they look.
