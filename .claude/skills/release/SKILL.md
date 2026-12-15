---
name: release
description: Release the Chrome extension to the Chrome Web Store, from checking the draft release to submitting it for review, with the user approving the upload and the submission. Use when asked to release, ship or publish the extension, or to plan or prepare a release.
---

# Release the Chrome extension

Merging to `main` adds each change to a draft GitHub release, `chrome-vX.Y.Z`, and deploys the API. Nothing reaches the store until the draft is published. The steps below take the draft to the store, with the listing updated in the same submission. `extensions/chrome/RELEASING.md` describes the same flow for people.

Ask the user before steps 2 and 4: one uploads to the store, the other submits a version for review.

## 1. Check what's going out

- Read the draft: `gh release view chrome-vX.Y.Z` (find the tag with `gh release list`). Note the changes and whether it has a **With store listing changes to upload** section.
- Check that CI passed on the latest commit on `main`, and ask the user whether any open pull request should go in first.
- Check the build on the live sites with the `check-real-sites` skill, in English and in every other language in `_locales`. Then ask the user to play a game on each site in their own Chrome with the build loaded unpacked, as `RELEASING.md` says. The sites' APIs turn away automated browsers, so nothing else checks real data in a real browser, and the checks don't cover playing.

## 2. Upload the package to the store's draft

```bash
gh workflow run chrome-extension.yml --ref main
```

Watch the run. Its **Upload to the Chrome Web Store draft** job builds `main` with the draft's version, uploads it and stops, without submitting. It refuses if a version is still in review. Note the commit it built.

Nothing should be merged to `main` between this step and step 4. If something is, run this step again, or publishing will upload the newer commit itself.

## 3. Update the listing

If the draft has listing changes, or this release adds a language, follow the `update-store-listing` skill: the user makes the changes in the dashboard, which extensions can't control, and you prepare each one. A new language is in the dashboard's dropdown now that the package with it is in the draft. Stop at **Save draft**.

## 4. Submit

Show the user the version, the changes and what changed in the listing, and ask them to approve submitting it. Then publish the draft, or let them press **Publish release** on GitHub:

```bash
gh release edit chrome-vX.Y.Z --draft=false
```

This tags the latest commit on `main` and runs the **Submit to Chrome Web Store** job. It checks whether that commit is the one uploaded in step 2: if so, it only submits the draft, listing included; if not, it uploads the tagged commit first. Watch the job and tell the user the state it reports, normally pending review.

If the job fails after step 2, nothing is submitted, but the store's draft already holds the package and the listing. Re-running the job uses the workflow from the tagged commit, so it fails the same way if the workflow is at fault. The user can submit the draft themselves with **Submit for review** in the dashboard, choosing to publish once approved. Then fix the workflow for next time.

## 5. After the review

Reviews have taken from about 10 minutes to about a day. The `check-production` skill shows which version the store serves. Once the new one is live, check production with that skill, and do anything that was waiting for it, such as pull requests marked to merge once the new version is live in the store.
