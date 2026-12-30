---
name: update-pictures
description: Remake and check every picture that shows the extension or the website - screenshot baselines, store screenshots, the promo tile, README images, the home page's pictures and the social previews. Use when a change alters how the panels, the card or the website look, when a screenshot test fails, or when asked to change one of those pictures.
---

# Update the pictures

When a change alters how something looks, update everything that shows it in the same pull request.

## 1. Remake them

1. If the website's game page or Practice changed, run `npm run store-pictures` in `site/`. It builds the website, and remakes the pieces of it that the store screenshots use (`extensions/chrome/tests/e2e/pages/website`). Nothing else remakes those. It needs `npm ci` in `insights/` too.
2. In `extensions/chrome`, with Docker running, run `npm run test:e2e:update-snapshots`. It remakes the baselines, the store screenshots, the promo tile, the README images, and the website's home page picture, which is one of those. After changing colours, run `npm run test:e2e -- --update-snapshots=all` instead, because Playwright forgives small differences and would leave the old picture. It rewrites every picture, and some then differ by a pixel or a shade that nobody can see: put those back with `git checkout`. If only the website changed, `npx vite build && node scripts/e2e-docker.mjs store-screenshots.spec readme-images.spec --update-snapshots=all` is enough.
3. If step 1 changed anything, or the website's name, logo, first example or game page did, run `npm run readme-pictures` in `site/`. It remakes the website's pictures in the README, `site/readme`.
4. If the website's first example or its headline changed, run `npm run social-image` in `site/`, which remakes the website's link preview.

## 2. Look

Open every image that changed, and those that didn't but should have.

## 3. Change by hand what nothing remakes

Check each one:

- the small pictures on the Lichess sign-in screen (`PREVIEW_PICTURES` in the extension's `src/lichess/preview-layout.js`)
- the small pictures on the website's home page (`OpponentPicture` and `PartsPicture` in `HomePage.jsx`)
- the promo tile's page (`tests/e2e/pages/promo-tile.html`)
- the README's text and the `alt` of its images
- the store descriptions (`store/<language>/description.txt`).

## 4. Say what follows

- **`hero.png` changed:** say so in the pull request. The repo's social preview, the picture that links to the repo show, is a copy of it. Only the user can replace that, by hand: GitHub's docs describe no other way, and its API can only read it (checked on 19 December 2026). Once the pull request is merged, ask the user to upload the new one from `main`, in the repo's **Settings**, under **Social preview**. It has to stay under 1 MB. It's out of date when these two differ:

  ```bash
  curl -sL "$(gh api graphql -F owner='{owner}' -F name='{repo}' -f query='query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { openGraphImageUrl } }' -q .data.repository.openGraphImageUrl)" | shasum
  git show origin/main:extensions/chrome/readme/hero.png | shasum
  ```

- **Anything in `extensions/chrome/store` changed:** the next release needs a listing upload, with the `release-with-store-listing` skill. If nothing visible changed there, tell the user that the upload can be skipped.
- **`readme/chesscom-*.png` changed:** merging deploys the website, because its home page uses it.

## How the store pictures should look

The five screenshots are scenes made of the real interface, enlarged and set flat under a headline, because the store shows them at half size and the user found plain annotated ones amateurish. The scenes are in `tests/e2e/store-scenes.js`, around the real panels on the showcase pages in `tests/e2e/pages`, and the words are in `store-texts.js`.

- Keep them flat: the user found tilted boards and skewed pictures cheap.
- Headlines use the website's heading style, not a wide one.
- The website appears at its real size, cropped, because the store shows the images at 1280 by 800 and anything shrunk looks soft.
- Use the website's teal (`#5fd3c1`), not the green that Chess.com uses.
- Keep the screenshots in the dark theme, so they look like one set, and spend the five on what players get: the panels, the card after a game and the website, not the sign-in screen.
- Show only what the extension really does, with realistic data.
- Keep the piece drawings in `showcase.js` original. Don't copy a licensed piece set.
- The promo tile is a small advert, not a screenshot: the logo and "Chess.com · Lichess", the headline "Know your opponent." with "opponent" in teal, one short line under it, and a flat results board, grouped by result like the panels', with the "56% won as White" card overlapping its corner. Keep the text that short, as the store shows the tile small. To change it, edit `promo-tile.html`, look at it rendered at twice the size, then update the baseline in Docker, whose fonts it's drawn with.

## The README's pictures

The extension's are in `extensions/chrome/readme`, not in `store`, because any change there marks the next release as having a store listing to upload. `tests/e2e/readme-images.spec.js` makes them at twice the size, so that they're sharp on GitHub, and three whole pages, of which the website's home page uses the Chess.com one in the visitor's language.

The website's are in `site/readme`. `website-badge.png` has the size of the store's badge, because the two stand side by side.

`chrome-web-store-badge.png` is Google's: its [rules](https://developer.chrome.com/docs/webstore/branding) allow only resizing it, and it must link to the store page.
