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

   The Lichess part needs a token in `LICHESS_PAT`, and is skipped without one. If the user keeps it in a password manager, have its CLI pass it to the command, for example `LICHESS_PAT="op://..." op run -- npm run test:e2e:sites`. Never print the token or write it to a file.

3. Look at every screenshot in `extensions/chrome/test-results/sites`. The test checks sizes and that data loaded, but only looking shows overlapping text, cut-off names or poor colours.

## What it covers

- **Chess.com:** a finished public game, with the panel open in two window heights and both themes.
- **Lichess:** a live game on Lichess TV, with every tab in two window widths and all three themes. The test marks the page as the viewer's own game, so no account is needed.

It doesn't cover playing a game while signed in, such as moving from one game to the next.

## When something looks wrong

Reproduce it in the e2e tests before fixing it, so it stays fixed:

1. Find the site's style or text that causes it.
2. Copy that into the page in `tests/e2e/pages`, or change the page inside one test with `routeModifiedPage`.
3. Check that the test fails, fix the extension, then run `npm run test:e2e:update-snapshots` and look at the changed images.
