---
name: show-before-after
description: Make a before/after page of a change to the panels, the after-game card or the website, from the real interface, and give the user its link. Use before building any change that players would see, when asked for a design, a mockup, options or a comparison, and again when the design changes.
---

# Show a change before and after

The user decides by looking, so show the change before you build it properly: a rough version in the worktree is enough. `capture.mjs` takes the same picture of `origin/main` and of your code, in every look, and makes the page. It takes about 30 seconds.

## 1. Try the change in the code

First look at how Chess.com and Lichess show the same thing, on their own pages and in Lichess's code, because players know it from there. A frame around a square, which neither of them has, looked wrong to the user at once. If you do it differently, tell the user why.

Edit the real components and styles. Keep it rough, with no tests yet. For more than one option, commit each on its own, and note the commits. `npm ci` has to have run in `site`, `insights` and `extensions/chrome`.

## 2. Say what to show

```bash
node .claude/skills/show-before-after/capture.mjs start "$CLAUDE_JOB_DIR/tmp/<name>"
```

Any folder outside the repo will do. It writes two scene files there, `website.spec.mjs` and `extension.spec.mjs`. Delete the one that you don't need. If the website and the extension's card both have the part that changes, keep both, and say why if only one should change.

A scene is a Playwright test. It gets the website to the right moment with `openGame("chesscom-031")` or `openList()`, or the extension with `game.open("whereTurned")` and `game.finish()`, and then takes one of these:

- `shoot(target, name)`: a picture of a locator, or of the whole window with `page`. A scene can take several, each with its own name. The names are the page's headings.
- `record(action, target, name)`: a video of what `action` does, at its real speed. Use it for anything that moves or changes. Only what's in the window gets recorded, so scroll there first. The videos have fewer pixels than the pictures, so take a picture too when the text matters.

Once a scene moves the mouse, both show its pointer, except on the phone, which has none: there, tap instead of hovering. In a video, move it with `page.mouse.move(x, y, { steps: 30 })`, so that it can be seen on its way. Pictures without the pointer made the user ask why one of two moves looked different.

The recorded games are in `insights/tests/fixtures`, and the extension's kinds of game in `extensions/chrome/tests/finished-games.js`. `game.panel` and `game.card` are the extension's parts. For anything else, look at how the e2e tests get there: every fixture of theirs works in a scene too.

Both show a little of what's around the target, and the window's whole width if the target fills most of it. Pictures cut at the target's edge made the user think that phones had no margin. For a whole page of the website, take `page.locator(".page")`, which has its header and footer too.

For an opponent with other results, pass `game.open("whereTurned", { analytics: createAnalytics({ … }) })`, from `extensions/chrome/tests/analytics.js`. Never give a sample player the name of a real one.

The scenes start with one game with White and one with Black. Keep both when the change shows anything about a game: a mistake that only showed with Black went unnoticed for as long as the scene here had White.

Choose the game where the change is hardest: the longest text, the most rows. If the layout changes, add a wide window, with `page.setViewportSize({ width: 1920, height: 1080 })` and `test.skip(look.place === "phone")`: the user asked how a button would look there.

### Several changes on one page

Put a `list.json` in the folder, with the changes in order of importance. The page then numbers them and starts with a table of contents:

```json
[
  { "name": "The heading of a scene", "why": "One or two plain sentences." },
  { "name": "Wording", "words": [{ "en": ["Before", "After"] }, { "ru": ["До", "После"] }] },
  { "name": "What a picture can't show", "points": ["One sentence each."] }
]
```

A `name` that a scene also uses gets its pictures. Fill in the examples in `words`, because nobody can judge `{move} allows {reply}`. Show one change only once: when it's also visible in another one's pictures, say so in `why`.

## 3. Take the pictures

```bash
node .claude/skills/show-before-after/capture.mjs <folder> --title "Two to four words" --about "One sentence on what changes."
```

- `--quick` takes only dark mode in English, for while you're still trying things.
- `--before <commit>` compares with something other than `origin/main`. Use it when the change builds on a pull request that the user has already agreed to, or its changes show up as new ones.
- `--side "Rounder=<commit>"` replaces "After" with a side of that name, as often as you like. `--side "Rounder="` is the code in the worktree.

It prints each part that differs and the sizes, in English and Russian. Read that before the pictures: **"No difference found" means that the scene doesn't show the change**, and a part that you didn't expect is a side effect. Then look at a few of the pictures yourself, with the Russian ones among them, at the size that they have on the page. If you can't tell before from after, neither can the user: leave that change out, or make it one that shows. If two headings show the same difference on another board or in other colours, keep the clearer one, and only tell the user that you checked the other.

## 4. Have it reviewed

Commit the rough version and get the UX review of the `review-change` skill, with a new reader if it has to be understood at a glance. Fix what they find and take the pictures again, so that the user decides on something that has nothing obvious left to improve.

## 5. Give the user the page

Publish the files in `<folder>/page` as an artifact with `publish_files`, and give the user the link. The page already follows the rules for artifacts. Say in your message what to decide, in a sentence or two, and not on the page. When the design changes, capture again and update the same artifact, with `mode: "replace"`.

Build it once they agree. If what you built differs from the page, say so.

## Good to know

- The scenes run in Playwright's Chromium with recorded games and lookups, so nothing is sent and no game is needed. On the real sites, other things can be in the way, such as Chess.com's ads: see `check-real-sites`.
- For a wait with the real Stockfish, put `test.use({ hasRealEngine: true })` in the scene's `test.describe`, and record it in one look only. Recordings share the computer, and one side of a pair once took 6 seconds longer than the other.
- For the panels while the games load, call `const release = api.hold()` and then `const opened = game.open(…)` without `await`, because it waits for the insights. Chess.com's panel is closed until you click `.ca_chesscom__handle`, and Lichess's tabs are `getByRole("tab").nth(…)`. After the pictures, or in the middle of `record`, call `release()` and await `opened`.
- For a moment in the middle of analysing the list, set `navigator.hardwareConcurrency` to 2 in `addInitScript`, which reads one game at a time, and answer only the questions of the first lost game. `answerOnlyTheStory` in `site/tests/e2e/recorded-engine.js` shows how, but it also keeps Stockfish's download from ending, so write your own after it. Hold back `*.wasm` for a second too, because the bar counts a slow download.
- To let the user click through it themselves, use `try-website-in-brave` or `try-extension-in-brave`.
- Playwright's browser doesn't show Windows' high-contrast mode, so before and after look the same. Take those pictures in the installed Chrome: see "Styles" in `site/CLAUDE.md`.
- Pictures that are files already, such as the store's, need no scene: give their item in `list.json` `"files": { "en": ["<before>", "<after>"] }`, as paths in the repo, which are read at each side's commit, or as absolute paths. `"width": 275` shows them at the size that the player sees. For options of one picture, list more than two, with `"sides": ["Today", "With a board", "With the record"]`.
- For a change to the store listing, also put the new tile, name and summary into our entry on the store's real search page, and take a picture of it: that's all most people see.
- To compare something else, such as the social previews, add it to `playwright.config.mjs` as a place rather than writing a page by hand.
