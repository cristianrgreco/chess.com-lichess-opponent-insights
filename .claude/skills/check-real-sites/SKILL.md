---
name: check-real-sites
description: Check the built Chrome extension on the live Chess.com and Lichess pages. Use after changing the extension's styles, layout or page scraping, before a release, or when asked to see the extension working for real.
---

# Check the extension on the real sites

Both sites may show a bot check to automated browsers. If one appears, the user completes it. Never try to get around it. Lichess's can also clear by itself after two minutes, so a Lichess test that took 2.2 minutes waited for that, not for Stockfish.

## Run it

1. Tell the user that a few browser windows will open, one after the other, and ask them to complete any "Verify you are human" check. They have five minutes per window.
2. From `extensions/chrome`, run this in the background:

   ```bash
   npm run test:e2e:sites
   ```

   The Lichess part shows live data with a token in `LICHESS_PAT`, and recorded data without one, which is enough to check text and layout. If the user keeps it in a password manager, have its CLI pass it to the command, for example `LICHESS_PAT="op://..." op run -- npm run test:e2e:sites`. Never print the token or write it to a file. The CLI waits for the user to approve, and gives up after about a minute with `authorization timeout`, so tell them before running it. If they're away, run without the token, or use CI's token with `gh workflow run live.yml --ref <branch>`.

3. If you changed text or layout, run it again with `EXTENSION_LANGUAGE=ru`. Russian is longer, and the sites' real fonts are wider than the e2e pages' fonts.
4. Look at every screenshot in `extensions/chrome/test-results/sites/en` and `ru`. The test checks sizes, that data loaded, and that text doesn't wrap or overlap, but only looking shows cut-off names or poor colours. Each run deletes the screenshots of the last one, so look before running it again.

## Let the user try it

If the user wants to browse with the extension themselves, run this from `extensions/chrome` in the background:

```bash
npm run try:sites
```

It builds the extension and opens a visible Chromium with a copy of `dist` loaded, on the same Chess.com game and Lichess page as the test. It uses a copy, so rebuilding `dist` doesn't break the extension in the open window. It stores `LICHESS_PAT`, if set, as the extension's Lichess token, and marks Lichess pages as the viewer's own game, as `sites.spec.js` does. Without a token, Lichess shows the extension's sign-in screen. It exits, and deletes the copy, once the user closes the window. `LICHESS_GAME_URL` works here too.

For real data from other players, such as players with few, many or unrated games, without a bot check, route the site to the e2e page the way `live.spec.js` does and change the player names.

## What it covers

- **Chess.com:** a finished public game, with the panel open in two window heights and both themes. First comes the outline that shows while the games load, in both themes.
- **Chess.com, from one game to the next:** in the normal layout, Theatre and Focus modes, the test gives the real board two games in a row, with the same call as Chess.com's own code (`createGame`), and expects each opponent, speed and card. The signed-in player and the opponents' statistics are made up. That game ended on time, so its card is about the clock, from either side. To see a card that names a move there, give the board the `tcn` of short games that ended by resignation, from `api.chess.com/pub/player/<name>/games/<yyyy>/<mm>`, until one's card does. A card that was seen in the open panel doesn't show beside it afterwards, so close the panel before the game ends, with its arrow, because an ad can cover the middle of its edge. Nothing here points at anything. For what shows on hover, take the picture with CDP's `Page.captureScreenshot`: Playwright's own can send the mouse away first, and then the picture lacks it.
- **Lichess's analysis page:** the card beside a public finished game, once Lichess has replaced the column that it's in. The test puts one of the players' names where Lichess has the signed-in player's.
- **Lichess:** a live game on Lichess TV, with every tab in two window widths, both while the games load and after, and all three themes. After a click on a tab, ← still steps through the moves. The test marks the page as the viewer's own game, so no account is needed. Lichess TV opens the next game as soon as one ends, so the test ignores that once the panel has loaded (`ignoreNavigation`).

After a reload, Lichess shows a finished game to its two players as the usual game page, with the whole panel. At the game's short address they get an analysis page, where only the card appears, and everyone else gets that page without the extension. To check on one of the user's own finished games, set `LICHESS_GAME_URL` to the link they give you, and have them sign in to Lichess in the window and open the link again. Don't commit the link: the long form identifies the player.

It doesn't cover playing a game while signed in. After changing how the extension follows games or shows the card, have the user play one with the `try-extension-in-brave` skill, once these tests pass.

Chess.com's end-of-game ad can overlap the panel's left edge. That's their ad, above the panel on purpose so their dialogs stay clickable. The extension doesn't hide ads.

## Reading the sites' own pages

To refresh the e2e pages in `tests/e2e/pages`, or to check a selector against the live markup, read a public page in the built-in browser, such as a Chess.com game or `chess.com/play/online`, or `lichess.org/tv`. It can run JavaScript in the page to read styles and the DOM, but can't load the extension, and Lichess sometimes shows it a bot check. Headless Playwright gets Cloudflare's 403 page on Chess.com, and since December 2026 on Lichess too. Lichess's styles are also in the `lichess-org/lila` repo, under `ui/`. To find a recent public Chess.com game, take a `url` from `https://api.chess.com/pub/player/<name>/games/<yyyy>/<mm>`.

Bot games aren't in the public API, and a guest's bot games aren't saved. To see one, the user signs in to Chess.com in their Chrome and plays at least 4 moves each against a bot at `chess.com/play/computer`. Wait for the end-of-game dialog before leaving the page, or the game isn't saved. Its Game Review link, `/analysis/game/computer/<id>/review`, gives the game page, `/game/computer/<id>`.

## When something looks wrong

Reproduce it in the e2e tests before fixing it, so it stays fixed:

1. Find the site's style or text that causes it.
2. Copy that into the page in `tests/e2e/pages`, or change the page inside one test with `routeModifiedPage`.
3. Check that the test fails, fix the extension, then run `npm run test:e2e:update-snapshots` and look at the changed images.
