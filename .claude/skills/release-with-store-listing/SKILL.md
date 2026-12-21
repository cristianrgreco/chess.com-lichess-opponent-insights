---
name: release-with-store-listing
description: Release the Chrome extension when the Chrome Web Store listing changes too, or update the listing on its own. The package goes into the store's draft first, the user updates the listing in the Developer Dashboard with Claude's help, and publishing submits both together. Use when the draft release lists "With store listing changes to upload", when a release adds a language, or when asked to change the store description, screenshots or promo tile.
---

# Release with store listing changes

Most releases don't touch the listing: use the `release` skill for those. This one takes three steps instead of one, because the listing can only be changed in the dashboard, by the user, and a new language only appears there once a package with it has been uploaded.

## The listing

It lives in `extensions/chrome/store/`, with a folder for each language in `_locales` (`en`, `ru`):

- `<language>/description.txt`: the detailed description, pasted as it is. The store shows plain text, so no Markdown.
- `<language>/screenshots/1-*.png` to `5-*.png`: 1280x800, uploaded in filename order.
- `promo/small-tile.png`: the 440x280 small promo tile, shared by every language. The store uses it in featured and category placements. There's no marquee tile: it only shows if Google features the extension.

The name and the short summary under it come from `extensionName` and `extensionDescription` in `_locales`, and ship with the package.

The store screenshot e2e test makes the screenshots, as scenes laid out in `tests/e2e/store-scenes.js`, around the real panels on the showcase pages in `tests/e2e/pages`, with the words in `store-texts.js`. The website's parts come from `npm run store-pictures` in `site/`. It also makes the tile, from `tests/e2e/pages/promo-tile.html`. `npm run test:e2e:update-snapshots` remakes them.

- Keep the screenshots in the dark theme, so they look like one set, and spend the five on what players get: the panels, the card after a game and the website, not the sign-in screen.
- Show only what the extension really does, with realistic data.
- Keep the piece drawings in `showcase.js` original. Don't copy a licensed piece set.
- The promo tile is a small advert, not a screenshot: the logo and "Chess.com · Lichess", the headline "Know your opponent." with "opponent" in the website's teal (`#5fd3c1`, not the green that Chess.com uses), one short line under it, and a flat results board, as the user found tilted pictures cheap, grouped by result like the panels', with the "56% won as White" card overlapping its corner. Keep the text that short, as the store shows the tile small. To change it, edit `promo-tile.html`, look at it rendered at twice the size, then update the baseline in Docker, whose fonts it's drawn with.
- In the descriptions, call the extension "this extension", or by its full name from `extensionName` ("Chess.com/Lichess Opponent Insights"). Never shorten it. Describe what players see, not setup steps such as signing in to Lichess. Every claim must be true of the code on `main`, and the languages must say the same thing.

The public listing is at `https://chromewebstore.google.com/detail/ldopalelffalhfdpfnljnepkglbocdgg?hl=<language>`. Read it with `curl`.

## Why the user does the dashboard part

The Chrome Web Store API can upload and submit a package, but can't change the listing (checked December 2026). Chrome doesn't let extensions script Chrome Web Store pages ("The extensions gallery cannot be scripted"), so Claude in Chrome can't use the dashboard, and the built-in browser can't open it. Third-party tools that drive the dashboard, such as `cws-listing-sync`, need a long-lived Google session and depend on an unsupported page. So the user makes the changes, and Claude prepares each one and checks the result.

## 1. Check what's going out

As in step 1 of the `release` skill: read the draft release, check CI on `main`, ask about open pull requests, and check the build on the live sites. Also read each `description.txt` against the extension on `main`, and fix the files in a pull request first if they're out of date.

## 2. Upload the package to the store's draft, once the user approves

```bash
gh workflow run chrome-extension.yml --ref main
```

Watch the run. Its **Upload to the Chrome Web Store draft** job builds `main` with the draft release's version, uploads it and stops, without submitting. It refuses if a version is still in review. Note the commit it built.

Don't merge anything to `main` until step 4, so the release is tagged at the commit in the store's draft. If something is merged, run this step again.

## 3. Update the listing with the user

Only ask for what changed since the version the store shows now, and say what's different in it, such as the one line of a description:

```bash
git diff chrome-vX.Y.Z origin/main -- extensions/chrome/store
```

Use the tag of the live version. If the listing was updated on its own since then, compare the descriptions with the public listing instead. Leave out the steps below for anything that's the same, and any language where nothing changed.

1. Open the folder for them with `open extensions/chrome/store`. They copy the descriptions from the files themselves, so don't put them on the clipboard.
2. Give them every step for every language in one numbered list, to do in one go, instead of waiting for them after each language: open the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) in Chrome, sign in, go to the extension's **Store listing**, then for each language select it in the dropdown at the top, paste its description, replace its screenshots and press **Save draft**.
3. Name the screenshots that changed by filename. They go in two places. **Global screenshots** are shared by every language: the English set goes there. **Localised screenshots** belong to the language selected at the top and replace the global ones for it: each other language's set goes there, and English's stays empty. Changing the global ones from another language's page changes them for English too.
4. If `promo/small-tile.png` changed, it goes on **Small promo tile**. It's shared by every language, so once is enough.
5. If `manifest.json` has a new permission, it needs a justification under **Privacy practices**. If the extension does something new, check there too that the single purpose and the data disclosures still cover it. The pull request that made the change should have the wording.
6. To check, ask to see Chrome: request computer use access to Google Chrome, which is granted read-only. Have the user select each language and scroll to the description and to both screenshot sections in turn, telling you each time, and zoom in on the thumbnails. The headlines tell the languages apart. **Save draft** is greyed out once everything is saved.
7. Ask them not to press **Submit for review**: the next step submits the package and the listing together.

## 4. Publish, once the user approves

Show the user the version, the changes and what changed in the listing, and ask them to approve submitting it. Check that `main` is still at the commit from step 2, then publish the draft:

```bash
gh release edit chrome-vX.Y.Z --draft=false
```

The **Submit to Chrome Web Store** job finds the upload from step 2 and only submits the draft, listing included. If `main` moved, it uploads the tagged commit first. Watch it and tell the user the state it reports.

If it fails, nothing is submitted, but the draft already holds the package and the listing: the user can press **Submit for review** in the dashboard, choosing to publish once approved. See the `release` skill for the other cases.

## 5. After the review

As in the `release` skill. A new listing goes live with the version.

## Updating the listing without a new version

Do step 3 only. The listing then needs a review of its own: the user presses **Submit for review** in the dashboard. The listing can't be edited while a version is in review.
