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

   The Lichess part shows live data with a token in `LICHESS_PAT`, and recorded data without one, which is enough to check text and layout. If the user keeps it in a password manager, have its CLI pass it to the command, for example `LICHESS_PAT="op://..." op run -- npm run test:e2e:sites`. Never print the token or write it to a file.

3. If you changed text or layout, run it again with `EXTENSION_LANGUAGE=ru`. Russian is longer, and the sites' real fonts are wider than the e2e pages' fonts.
4. Look at every screenshot in `extensions/chrome/test-results/sites/en` and `ru`. The test checks sizes, that data loaded, and that text doesn't wrap or overlap, but only looking shows cut-off names or poor colours. Each run deletes the screenshots of the last one, so look before running it again.

## Let the user try it

If the user wants to browse with the extension themselves, open a visible Chromium with a copy of `dist` loaded, and leave it open until they close it. Use a copy, because rebuilding `dist` breaks the extension in an open window. Lichess only shows insights to a signed-in player in a game, so tell them to sign in, or mark the page as their game the way `sites.spec.js` does.

## What it covers

- **Chess.com:** a finished public game, with the panel open in two window heights and both themes.
- **Lichess:** a live game on Lichess TV, with every tab in two window widths and all three themes. The test marks the page as the viewer's own game, so no account is needed.

Lichess shows a finished game as an analysis page, without the extension, to everyone except its two players. To check on one of the user's own finished games, set `LICHESS_GAME_URL` to the link they give you, and have them sign in to Lichess in the window and open the link again. Don't commit the link: the long form identifies the player.

It doesn't cover playing a game while signed in, such as moving from one game to the next.

Chess.com's end-of-game ad can overlap the panel's left edge. That's their ad, above the panel on purpose so their dialogs stay clickable. The extension doesn't hide ads.

## When something looks wrong

Reproduce it in the e2e tests before fixing it, so it stays fixed:

1. Find the site's style or text that causes it.
2. Copy that into the page in `tests/e2e/pages`, or change the page inside one test with `routeModifiedPage`.
3. Check that the test fails, fix the extension, then run `npm run test:e2e:update-snapshots` and look at the changed images.
