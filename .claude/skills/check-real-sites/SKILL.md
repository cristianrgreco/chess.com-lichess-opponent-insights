---
name: check-real-sites
description: Check the built Chrome extension on the live Chess.com and Lichess pages. Use after changing the extension's styles, layout or page scraping, before a release, or when asked to see the extension working for real.
---

# Check the extension on the real sites

Both sites may show a bot check to automated browsers. If one appears, the user completes it. Never try to get around it.

## Run it

1. Tell the user that two browser windows will open, one after the other, and ask them to complete any "Verify you are human" check. They have five minutes per window.
2. From `extensions/chrome`, run this in the background:

   ```bash
   npm run test:e2e:sites
   ```

   The pages are live, but the panels show recorded data: the test mocks the sites' APIs, which turn away automated browsers. Layout and text are what this checks. Real data in a real browser is the user's own check, below.

3. If you changed text or layout, run it again with `EXTENSION_LANGUAGE=ru`. Russian is longer, and the sites' real fonts are wider than the e2e pages' fonts.
4. Look at every screenshot in `extensions/chrome/test-results/sites/en` and `ru`. The test checks sizes, that data loaded, and that text doesn't wrap or overlap, but only looking shows cut-off names or poor colours. Each run deletes the screenshots of the last one, so look before running it again.

## Let the user try it

If the user wants to browse with the extension themselves, run this from `extensions/chrome` in the background:

```bash
npm run try:sites
```

It builds the extension and opens a visible Chromium with a copy of `dist` loaded, on the same Chess.com game and Lichess page as the test. It uses a copy, so rebuilding `dist` doesn't break the extension in the open window. It marks Lichess pages as the viewer's own game, as `sites.spec.js` does. It exits, and deletes the copy, once the user closes the window. `LICHESS_GAME_URL` works here too.

The panels ask the real sites' APIs here. Lichess accepts a visible Chromium, but Chess.com's Cloudflare may challenge it, and then the Chess.com panel shows an error. That's a limit of the automated browser, not of the extension.

## Check real data in the user's own Chrome

Only the user's own Chrome shows whether the sites' APIs serve the extension to real players. Do this before a release, and after any change to what it asks the sites for:

1. From `extensions/chrome`, run `npm run build`.
2. Ask the user to turn off the store version at `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose the `dist` folder. Give them its full path.
3. Ask them to open a Chess.com game and a Lichess game of their own, and to tell you whether the panels fill in. Lichess shows the panel only to a player in the game.
4. Afterwards, they remove the unpacked copy and turn the store version back on.

Don't load the extension or change Chrome's settings yourself.

## What it covers

- **Chess.com:** a finished public game, with the panel open in two window heights and both themes.
- **Lichess:** a live game on Lichess TV, with every tab in two window widths and all three themes. The test marks the page as the viewer's own game, so no account is needed.

Lichess shows a finished game as an analysis page, without the extension, to everyone except its two players. To check on one of the user's own finished games, set `LICHESS_GAME_URL` to the link they give you, and have them sign in to Lichess in the window and open the link again. Don't commit the link: the long form identifies the player.

It doesn't cover playing a game while signed in, such as moving from one game to the next.

Chess.com's end-of-game ad can overlap the panel's left edge. That's their ad, above the panel on purpose so their dialogs stay clickable. The extension doesn't hide ads.

## Reading the sites' own pages

To refresh the e2e pages in `tests/e2e/pages`, or to check a selector against the live markup, read a public page in the built-in browser, such as a Chess.com game or `chess.com/play/online`, or `lichess.org/tv`. It can run JavaScript in the page to read styles and the DOM, but can't load the extension, and Lichess sometimes shows it a bot check. Headless Playwright gets Cloudflare's 403 page on Chess.com. Lichess's styles are also in the `lichess-org/lila` repo, under `ui/`. To find a recent public Chess.com game, take a `url` from `https://api.chess.com/pub/player/<name>/games/<yyyy>/<mm>`.

Bot games aren't in the public API, and a guest's bot games aren't saved. To see one, the user signs in to Chess.com in their Chrome and plays at least 4 moves each against a bot at `chess.com/play/computer`. Wait for the end-of-game dialog before leaving the page, or the game isn't saved. Its Game Review link, `/analysis/game/computer/<id>/review`, gives the game page, `/game/computer/<id>`.

## When something looks wrong

Reproduce it in the e2e tests before fixing it, so it stays fixed:

1. Find the site's style or text that causes it.
2. Copy that into the page in `tests/e2e/pages`, or change the page inside one test with `routeModifiedPage`.
3. Check that the test fails, fix the extension, then run `npm run test:e2e:update-snapshots` and look at the changed images.
