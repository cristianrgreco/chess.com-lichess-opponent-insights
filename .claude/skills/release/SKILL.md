---
name: release
description: Release a new version of the Chrome extension to the Chrome Web Store when the store listing stays the same, which is the usual case. Use when asked to release, ship or publish the extension, or to plan a release. If the draft release has a "With store listing changes to upload" section, or adds a language, use release-with-store-listing instead.
---

# Release the Chrome extension

Merging to `main` adds each change to a draft GitHub release, `chrome-vX.Y.Z`, and deploys the API. Publishing the draft submits the extension to the store. This skill is for a release where only the extension changes. When the store listing changes too, use `release-with-store-listing`.

## 1. Check what's going out

- Find the draft with `gh release list` and read it with `gh release view chrome-vX.Y.Z`. If it has a **With store listing changes to upload** section, or the release adds a language to `_locales`, stop and use `release-with-store-listing`.
- Check that CI passed on the latest commit on `main`, and ask the user whether any open pull request should go in first.
- Check the build on the live sites with the `check-real-sites` skill, in every language in `_locales`. Then ask the user to play a game on each site in their own Chrome with the build loaded unpacked, as `RELEASING.md` says. The sites' APIs turn away automated browsers, so nothing else checks real data in a real browser, and the checks don't cover playing.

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

## 3. After the review

Reviews have taken from about 10 minutes to about a day. The `check-production` skill shows which version the store serves. Once the new one is live, check production with that skill, and do anything that was waiting for it, such as pull requests marked to merge once the new version is live in the store.
