---
name: update-store-listing
description: Update the Chrome Web Store listing's descriptions and screenshots from extensions/chrome/store, through the Developer Dashboard in the user's own Chrome. Use when a draft release lists "With store listing changes to upload", or when asked to update the store description or screenshots.
---

# Update the store listing

The listing lives in `extensions/chrome/store/`:

One folder for each language in the dashboard's language dropdown, named after `_locales` (`en`, `ru`):

- `<language>/description.txt`: the detailed description. Paste it as it is: the store shows plain text, so no Markdown.
- `<language>/screenshots/1-*.png` to `5-*.png`: 1280x800, made by the store screenshot e2e test, uploaded in filename order. Each language has its own set, so Russian users see the extension in Russian.

The name and the short summary under it come from `extensionName` and `extensionDescription` in `_locales`. They ship with each release, so they aren't part of this.

The Chrome Web Store API can upload and publish a package, but can't change the listing (checked December 2026). The dashboard is the only way. Third-party tools that drive it, such as `cws-listing-sync`, need a long-lived Google session and depend on an unsupported page, so do it with the user instead.

## When

Before the draft release is published. Publishing uploads the new package into the dashboard's draft and submits that draft for review, so a listing saved there first goes live with the version it describes. A listing saved after that waits for the next submission.

While a version is in review, the dashboard won't let the listing be edited. Wait until the review ends.

A language only appears in the dropdown once a package with it has been uploaded. For a language the store hasn't seen, add its listing after that release has been reviewed. The listing then has to be submitted on its own: tell the user, and let them press **Submit for review**.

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
2. Use Claude in Chrome, in the user's own Chrome. If it isn't connected, ask the user to open Chrome and sign in to the Claude extension. Ask the user to sign in to the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) themselves, with 2-step verification. Never enter their Google password or codes.
3. Open the extension's **Store listing**. For each language in the dropdown, replace the description with the contents of that language's `description.txt`.
4. For each language, remove the old screenshots and upload that language's five files in filename order.
5. Press **Save draft**. Reload, and check each language's description and its five screenshots in order.
6. Open the **Privacy** tab and compare its answers with what the extension sends. The API gets the opponent's username and, on Lichess, the player's access token. If the answers don't match, tell the user. Don't change them yourself.
7. Stop there. Don't press **Submit for review**: publishing the draft GitHub release submits the new version along with the listing.

If the dashboard asks for anything else, such as confirming account details or accepting terms, stop and hand it to the user.
