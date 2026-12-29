---
name: release
description: Release a new version of the Chrome extension to the Chrome Web Store when the store listing stays the same, which is the usual case. Use when asked to release, ship or publish the extension, or to plan a release. If the draft release has a "With store listing changes to upload" section, or adds a language or a permission, use release-with-store-listing instead.
---

# Release the Chrome extension

Merging an extension change to `main` adds it to a draft GitHub release, `chrome-vX.Y.Z`. API changes deploy when they're merged, separately from releases. Publishing the draft submits the extension to the store. This skill is for a release where only the extension changes. When the store listing changes too, use `release-with-store-listing`.

## 1. Check what's going out

- Find the draft with `gh release list` and read it with `gh release view chrome-vX.Y.Z`. If it has a **With store listing changes to upload** section, or the release adds a language to `_locales`, stop and use `release-with-store-listing`. Do the same if `git diff <last tag> origin/main -- extensions/chrome/manifest.json` shows a new permission, because the dashboard asks what each one is for.
- Check that CI passed on the latest commit on `main`, and ask the user whether any open pull request should go in first.
- Check the build on the live sites with the `check-real-sites` skill, in every language in `_locales`. Then suggest the user plays a game on each site with it, signed in, because the checks cover neither playing nor the card after a game. The `try-extension-in-brave` skill opens a window that stays signed in. Without Brave, use `npm run try:sites`, which starts signed out every time.
- Before a minor version, suggest that the user asks a strong player what looks wrong, with links to three of that player's own games on the website: a win, a loss and a draw, with both colours among them. One of them saw at a glance what a full check had missed. Never name them in the repo.

## 2. Publish, once the user approves

Show the user the version and the changes, and ask them to approve submitting it. Then publish the draft, or let them press **Publish release** on GitHub:

```bash
gh release edit chrome-vX.Y.Z --draft=false
```

This tags the latest commit on `main` and runs the **Chrome extension** workflow. Its **Submit to Chrome Web Store** job runs the tests, builds the tagged commit with the tag's version, uploads it to the store and submits it for review, to publish once approved. Watch it with `gh run watch` and tell the user the state it reports, normally pending review.

If the job fails:

- **"Version … is still in review":** the previous version's review isn't done. Re-run the failed job with `gh run rerun <run id> --failed` once it is.
- **After the upload:** the store's draft holds the new package, so the user can submit it themselves with **Submit for review** in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), choosing to publish once approved.
- **Before the upload:** re-running uses the workflow from the tagged commit, so it fails the same way if the workflow is at fault. Fix the workflow on `main`, upload with `gh workflow run chrome-extension.yml --ref main`, then have the user press **Submit for review**.

## 3. Finish without waiting for the review

The release is done once the store reports **pending review**. A review takes from about 10 minutes to about a day, and Google emails the user when it's over. Don't watch the store or poll it for the new version. Tell the user that it's submitted, list what's left to do once it's live, such as pull requests marked to merge then, and finish.

When the user says it's live, or asks, check production with the `check-production` skill, which also shows the version that the store serves. Then do what was on that list.
