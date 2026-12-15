---
name: upload-store-screenshots
description: Replace the Chrome Web Store listing screenshots with the ones in extensions/chrome/screenshots, through the Developer Dashboard in the user's own Chrome. Use when a draft release lists "With new store screenshots to upload", or when asked to update the store screenshots.
---

# Upload the store screenshots

The Chrome Web Store API can upload and publish a package, but not listing images (checked December 2026). The dashboard is the only way. Third-party tools that drive it, such as `cws-listing-sync`, need a long-lived Google session and depend on an unsupported page, so do it with the user instead.

1. Make sure `main` has the screenshots to upload, and that they are the ones the draft release will ship: `extensions/chrome/screenshots/1-*.png` to `5-*.png`, 1280x800.
2. Use Claude in Chrome, in the user's own Chrome. Ask the user to sign in to the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) themselves, with 2-step verification. Never enter their Google password or codes.
3. Open the extension's **Store listing**. Remove the old screenshots and upload the five files in filename order.
4. Press **Save draft**, then reload and check there are five screenshots in the right order.
5. Stop there. Don't press **Submit for review**: publishing the draft GitHub release submits the new version along with the listing.

If the dashboard asks for anything else, such as confirming account details or accepting terms, stop and hand it to the user.
