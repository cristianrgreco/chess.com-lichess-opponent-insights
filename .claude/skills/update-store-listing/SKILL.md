---
name: update-store-listing
description: Update the Chrome Web Store listing's descriptions and screenshots from extensions/chrome/store, with the user, through the Developer Dashboard. Use during a release, when the draft release lists "With store listing changes to upload", or when asked to update the store description or screenshots.
---

# Update the store listing

The listing lives in `extensions/chrome/store/`:

One folder for each language in the dashboard's language dropdown, named after `_locales` (`en`, `ru`):

- `<language>/description.txt`: the detailed description. Paste it as it is: the store shows plain text, so no Markdown.
- `<language>/screenshots/1-*.png` to `5-*.png`: 1280x800, made by the store screenshot e2e test, uploaded in filename order. Each language has its own set, so Russian users see the extension in Russian.

And shared by every language: `promo/small-tile.png`, the 440x280 small promo tile under **Global assets**. The store uses it in featured and category placements. `tests/e2e/pages/promo-tile.html` draws it, and the store screenshot test makes it. There's no marquee tile: it only shows if Google features the extension.

The name and the short summary under it come from `extensionName` and `extensionDescription` in `_locales`. They ship with each release, so they aren't part of this.

The Chrome Web Store API can upload and publish a package, but can't change the listing (checked December 2026). The dashboard is the only way, and only the user can use it: Chrome doesn't let extensions script Chrome Web Store pages ("The extensions gallery cannot be scripted"), so Claude in Chrome can't, and the built-in browser can't open them. Third-party tools that drive the dashboard, such as `cws-listing-sync`, need a long-lived Google session and depend on an unsupported page. So the user makes the changes, and Claude prepares each one.

## When

During a release, after the package has been uploaded to the store's draft and before it is submitted: see the `release` skill. Submitting sends the draft for review, listing included, so the listing goes live with the version it describes.

A language only appears in the dashboard's dropdown once a package with it has been uploaded, which is why the upload comes first.

While a version is in review, the dashboard won't let the listing be edited. Wait until the review ends.

## Writing the description

- Call the extension "this extension", or by its full name from `extensionName` ("Chess.com/Lichess Opponent Insights"). Never shorten the name.
- Describe what players see, not setup steps such as signing in to Lichess.
- Every claim must be true of the code on `main`.

## The screenshots

`tests/e2e/store-screenshots.spec.js` takes them from the showcase pages in `tests/e2e/pages`, and `npm run test:e2e:update-snapshots` remakes them.

- Keep all five in the dark theme, so they look like one set.
- Spend the slots on the panels' main views, not the sign-in screen.
- Show only what the extension really does, with realistic data.
- Keep the piece drawings in `showcase.js` original. Don't copy a licensed piece set.

## Before uploading

Read each `description.txt` against the extension on `main`. Every feature it lists must exist, nothing removed may still be listed, and the languages must say the same thing. Fix the files in a pull request first if not.

The public listing, without signing in, is at `https://chromewebstore.google.com/detail/ldopalelffalhfdpfnljnepkglbocdgg?hl=<language>`. Read it with `curl`: the built-in browser can't open the Chrome Web Store.

## Upload

1. Use `main`, so the listing matches what the draft release will ship.
2. Ask the user to open the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) in Chrome, sign in themselves and go to the extension's **Store listing**.
3. Open the folder for them with `open extensions/chrome/store`, and put the first language's description on their clipboard with `LANG=en_US.UTF-8 pbcopy < extensions/chrome/store/en/description.txt`. Without `LANG`, `pbcopy` reads the file as Mac Roman and garbles the bullets and the Russian.
4. For each language in the dashboard's dropdown, ask them to paste the description over the old one and press **Save draft**. Once they've finished a language, put the next one's description on the clipboard.
5. If `promo/small-tile.png` changed, ask them to drop it on **Small promo tile** under **Global assets**.
6. Screenshots go in two places, on any language's page. **Global screenshots** are shared by every language: put the English set there. **Localised screenshots** belong to the language selected at the top and replace the global ones for it: put each other language's set there, and leave English's empty. Changing the global ones from another language's page changes them for English too.
7. To check, ask the user to let you see Chrome: computer use can capture the window read-only, as Chrome is only granted for reading. Have them select each language and scroll to the description and to both screenshot sections in turn, and zoom in on the thumbnails: the showcase pages' own text, such as "London System" or «Лондонская система», tells the languages apart.
8. Ask them to look at the **Privacy** tab and compare its answers with what the extension sends. It sends nothing to us: it asks Chess.com and Lichess for the opponent's public games itself, and keeps only the player's last tab. Versions before the one that moved this into the extension sent the opponent's username to our API and, on Lichess, the player's access token. If the answers don't match, say so, and leave the decision to them.
9. Ask them not to press **Submit for review**: publishing the draft GitHub release submits the new version along with the listing.
