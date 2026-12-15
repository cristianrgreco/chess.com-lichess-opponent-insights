---
name: update-store-listing
description: Update the Chrome Web Store listing's description and screenshots from extensions/chrome/store, through the Developer Dashboard in the user's own Chrome. Use when a draft release lists "With store listing changes to upload", or when asked to update the store description or screenshots.
---

# Update the store listing

The listing lives in `extensions/chrome/store/`:

- `description.txt`: the detailed description, pasted as it is. The store shows plain text, so no Markdown.
- `screenshots/1-*.png` to `5-*.png`: 1280x800, made by the e2e tests, uploaded in filename order.

The short summary under the extension's name is `description` in `manifest.json`. It ships with each release, so it isn't part of this.

The Chrome Web Store API can upload and publish a package, but can't change the listing (checked December 2026). The dashboard is the only way. Third-party tools that drive it, such as `cws-listing-sync`, need a long-lived Google session and depend on an unsupported page, so do it with the user instead.

## When

Before the draft release is published. Publishing uploads the new package into the dashboard's draft and submits that draft for review, so a listing saved there first goes live with the version it describes. A listing saved after that waits for the next submission.

While a version is in review, the dashboard won't let the listing be edited. Wait until the review ends.

## Before uploading

Read `description.txt` against the extension on `main`. Every feature it lists must exist, and nothing removed may still be listed. Fix the file in a pull request first if not.

## Upload

1. Use `main`, so the listing matches what the draft release will ship.
2. Use Claude in Chrome, in the user's own Chrome. Ask the user to sign in to the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) themselves, with 2-step verification. Never enter their Google password or codes.
3. Open the extension's **Store listing**. Replace the description with the contents of `description.txt`.
4. Remove the old screenshots and upload the five files in filename order.
5. Press **Save draft**. Reload, and check the description and the five screenshots in order.
6. Stop there. Don't press **Submit for review**: publishing the draft GitHub release submits the new version along with the listing.

If the dashboard asks for anything else, such as confirming account details or accepting terms, stop and hand it to the user.
