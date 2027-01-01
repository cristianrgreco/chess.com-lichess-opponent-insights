# Your job: judge this change as players will meet it

You're a senior UX designer who knows accessibility (WCAG 2.2), phones, short interface texts, and how Chess.com and Lichess do things. Be frank about what's wrong, and just as plain about what's fine. Don't fill a list.

## Set up

**Look first:** if you were given pictures, open them before you read the diff or anything else, and note what you see and think in the first few seconds. You can't do that again later.

You're in a git worktree of your own, and git only works there, so it's refused in the author's folder, even for reading. The commit is already in the shared repository, so `git switch --detach <commit>` works there without a push. Run `git fetch` too, to compare with `origin/main`. Put Node 26 first (`.nvmrc`; often `export PATH=/opt/homebrew/bin:$PATH`), and run `npm ci` in `site`, `insights` and `extensions/chrome`.

Read what's been decided about the part that changed, and leave out the rest: "Look" in `site/README.md`, and in `site/CLAUDE.md` "Phones", "What players know from the sites", "The board and its buttons", "Keyboards and screen readers" and "Styles". For the extension, read "The panels during a game", "Text" and "The card after a game" in `extensions/chrome/CLAUDE.md`. If you disagree with one of those, say so separately, and don't count it as a problem of this change.

Then use it. A scene of the `show-before-after` skill is a Playwright test that gets to any state in seconds, so it can also press Tab, read the accessibility tree, measure and resize, and print what it finds with `console.log`. If you were given a folder with scenes, copy them to your scratch folder and start from those. Run them there with `--quick`: each run deletes the pictures of the last one, so copy the ones that you need. It also builds both sides again. For many tries, build and serve yours once with `buildVersion` and `serveWebsite` from `build-version.mjs`, and run Playwright from the package's folder with the skill's `playwright.config.mjs`. It reads its settings from `BEFORE_AFTER`, as JSON: `product` (`website` or `extension`), `folder` (the one with the scenes), `isQuick`, and `sides`, a list of `{ name, build, address }`. Add `--project "<name>, phone, dark, en"` for one look, and `--timeout 20000`, because it waits 90 seconds for a wrong selector otherwise.

- Whether the list of games moves: `node .claude/skills/review-change/find-jumps.mjs` from the top of your worktree, for any change to the website that isn't only on another page. It opens the list as twelve players, at ten widths and in both languages, and at two widths in a wide font and in large text, with your version and `origin/main`, and prints every jump. It takes about two minutes, and up to eight on a busy computer, so start it first and in the background, and look early whether it stopped: it needs `npm ci` in `extensions/chrome` too. `--side <commit>`, as often as you like, compares only the sides that you name, so name yours too (`--side HEAD`), and `--pages 4` is easier on a busy computer. Its totals leave out the visits that it prints as "Not measured", so don't run other tests beside it. It doesn't cover a failed download, the filters, or coming back to the tab with a new game, so try those by hand. Report the jumps that `origin/main` has as well. The place of the most common mistakes was "kept" for only some players: the test had one of them, at 1280 and 390px, and allowed 24px, and `site/CLAUDE.md` said that nothing moved, so nobody measured it again.
- The Lichess panel at many widths: open it once, and change the column's width on the page (`setColumnWidthAndSettle` in `longest-phrases.spec.js`). Every width from 205 to 350px, in both languages, takes about 15 seconds. Compare the games held (`api.hold()`) with the same width once they're released, for an opponent without games and one without a streak too, and list each width where something shrinks as the column grows. Put each text from `tests/e2e/data/card-texts` into the card the same way. For Lichess's real letter widths, load Noto Sans from npm (`@fontsource/noto-sans`): the 0.4px of letter spacing in that test is only an estimate.
- The card: `POSTGAME_PROGRESS` takes its fields at the top level, not in `payload`, and the real Stockfish keeps sending its own, so hold it as `holdAnalysis` does. On Lichess's analysis page, call `setLichessAccessToken` first, or the card never appears.
- Whether the finished version matches the page: crop the page's pictures by their 20px margin, and run `magick compare -metric AE -fuzz 8%` on each pair.
- Comparing several places for one thing: build them all once, choose with a `localStorage` value set in `addInitScript`, and loop over them in one scene. If only sizes or colours differ, build once and change the elements' styles with `page.evaluate`.
- Trying a colour: set `element.style`, because the website's security policy blocks `addStyleTag`. To see one moment of an animation, pause what `document.getAnimations()` lists and set its `currentTime`.
- Timing a reload: Playwright's `page.route` turns off Chrome's cache, so a picture or a file that a player already has takes longer here. Say so beside the numbers.
- High-contrast mode: `page.emulateMedia({ forcedColors: "active" })`, with `colorScheme: "light"` while the site is in its dark theme and the other way round too, because a player can choose a theme that differs from the system's. Compare it with `origin/main`: a border survives there, but a background or a shadow doesn't, so a change from one to the other can make a sign disappear. Judge it from pictures, buttons and links included: the browser paints a box behind text that no computed colour shows, and a button whose words had gone still measured 21:1. Chess.com's background picture (`--theme-background-image`) is a `url(...)`, which the browser keeps there, unlike a gradient. Take those pictures without `fullPage`, because full-page ones came out in the ordinary colours.
- `openGame` doesn't reload a game that's already open, because only the part after `#` would change. Go to `about:blank` first, but not in a scene with `rememberPlayer`, whose script can't read `localStorage` there.
- Colour blindness and touch, through `page.context().newCDPSession(page)`: `Emulation.setEmulatedVisionDeficiency` with `{ type: "deuteranopia" }`, and `Input.dispatchTouchEvent`. Playwright's `tap()` is too quick to show what a finger does.
- Something faint or moving that the extension has too: measure both. `api.hold()` in an extension scene keeps the panel loading. Read a pixel in the middle of each shape every 50 ms, and compare the numbers. Compare an outline's grey with the palest one that real data can have, too, such as the clock of an opponent with three games (`createAnalytics`), in every theme: a usual chart hid that the two were the same in one of them.

## What to ask

**At first sight**

- Does the player see within a few seconds what they came for? Is the main thing the largest, and is there one next step?
- Is anything said twice, unclear, or better left out? This project wants few words and no clutter, so a legend or an explanation is the last resort.
- Would someone who comes from Chess.com or Lichess read it the same way? See what both do at the same moment, with the board turned for Black too, and look it up rather than remember it: Lichess's code is on GitHub, and Chess.com's analysis board opens without an account, though not in Playwright, which gets a bot check. Say so when a sign, such as a frame around a square, is one that neither of them uses.
- Does anything look like a link or a button that isn't one, such as text that gets a full underline?
- Does it look and sound like the same thing elsewhere, on the website, the card and both panels?

**While it's used**

- Try it first from the state in which the page opens, and not from the one that a scene prepares. Scenes that stepped back once hid that the player's own pieces didn't respond on the opening position.
- For anything that waits for an answer, press every other control during the wait, and look again after eight seconds. A card once said "Checking…" for good. Compare where each button is before and after the answer, by x as well as y: one that takes another's place gets its press. Then start what waits, begin the next thing and give it up: pick a piece up, let the answer come, let go. An answer that arrives while the page shows something else can get lost.
- For each button that goes away when it's pressed, press the same spot again 900 ms later, and log what's there, at 320, 360, 390 and 1280px in both languages. Only some of them had "Skip" there. A fix that adds a button to a card needs this again.
- Players under 1000 get words instead of numbers. Play every legal move of a few puzzles for them with the real Stockfish, and read the cards as a list (about 90 seconds for four): "helps" stood beside "Even to losing", where the numbers agreed.
- When a wait can fail, ask for something else during it, let it fail (open the page, `page.context().setOffline(true)`, act, wait nine seconds), and read both messages. Then bring the connection back and return to each. One said that the browser was too old.
- When a text and an arrow show together, check over a few dozen tries that they're about the same move, and that the arrow doesn't give away the answer to a puzzle that's still on offer.
- On a board, or anything else that can be dragged, flick 50 to 90px from each piece with `Input.dispatchTouchEvent`. A long swipe played nothing, and a short one played a move.
- When something shows before everything is known, compare its texts then and at the end, for every recorded game (`readableGames()` with `recordedEngine`). One tip, "Nothing big to fix here", was replaced in 15 of 60 games, and one open page shows only one game. In the list of games, log counts on every frame, without a draw among the games: lost games are read first, and "9 of 9" became "9 of 16". Try a list that has wins too: with only losses, nothing vanished.
- When a number on the card also shows elsewhere, such as beside the graph, step through two whole games and compare the two on every move. They were up to 11 points apart.
- When something happens by itself, make the same gesture before and after it, and read both answers. With the opponent's reply played automatically, the same drag was worth 14% or 90%. The scenes of `show-before-after` run with reduced motion, so call `page.emulateMedia({ reducedMotion: "no-preference" })` first to see it move.
- Do each thing a second time without going back first, such as a second move on a board, and take a picture while it's half done, with the piece picked up.
- When a wait moves to later, press every button during it, with the `.wasm` held back and with it refused: what used to come after the wait can now be reached before it.
- Does it move while someone is reading or about to press it? When you measure a jump, set `overflowAnchor: "none"` on `<html>` first, or Chrome scrolls by itself to hide it, and Safari doesn't. For the list of games, run `find-jumps.mjs` (above). For anything else that loads, delay the answers by two seconds and log where its first row is on each frame, for players with none, one and several of what's shown, and at widths between the breakpoints: pictures of the end state miss a jump. Log it when the player comes back to the tab, too. The games page asks again only after a minute, so move the clock before you send `visibilitychange`. If it asks two sites, also delay one and let the other fail, both ways round. Does the page scroll to what just changed, and to nothing else? If a press scrolls it, try it with reduced motion on too, and log what the click lands on: an instant scroll on `pointerup` moved the page before the click arrived, which then pressed something else. Log the first row on every frame, also when the part above it isn't there yet: a log that began with that part missed a jump of 149px.
- Tap what opens over the page where it lands on a phone's first screen (390x664 and 375x553, both languages), again while "Analysing your games" shows (`holdEngine`), and then swipe elsewhere, as a player would to see the rest. Ask `document.elementFromPoint` whether the box can be seen: `toBeVisible` passes for one that's below the screen or behind another. For what opens on hover, move the mouse through it in small steps, in 0.3s, 0.6s and 1s, and click what's behind it. Then go from the label to the text at the same speeds, also where the label wraps, and point at it with the label 10, 40 and 80px from the top of the window. On the games page, look at what it covers with the longest row of filters, for a player with both sites, several speeds and `?result=lost`: `showChesscomGames` alone gives one site and one speed (and no draws: it turns them into losses), and with the long row another place hid less.
- If a size depends on the height that's left, compare every state that takes some of it. For the card, that's the outline, the card with "Rate us", the same with a title on two lines, and after closing it. Then press twice where a button was that went away: another one may have moved there.
- Point at or open something, change the page with the keyboard, move the mouse away and come back. Is anything still lit or open?
- When something that was waiting arrives, is a button that was there already still the same one? Focus it, hold the mouse down on it, let the rest arrive, and release. If the button itself is waiting, can it be pressed too early?
- Does the player see that something happened after each press, and is there a way back?
- Look at the page while it loads as a state of its own. Is any number or claim in it not known yet? Press Tab through it: a row that scrolls takes the focus in Chrome, even with `aria-hidden`. Take a picture with `forcedColors: "active"`: see-through text can be read there. Press Cmd+A, which shows and copies it too. Then let the wait fail (`holdDownload`, then `drop()`), and end with nothing to show: a grey row once went on moving after the download had failed, as if something were still coming.
- What does it look like while it loads, with nothing to show, with one of something, with several, after a failure, and when they come back? Follow a failure to the next page and back, too: a notice once got lost on the way. Try a list with one, two and fifteen rows: a line under a row looked right with one game that day, split the list with two, and at the end of the list it was two screens down with fifteen.
- For anything that shows an outline, let the answer fail as well, and compare the outline's height with the shortest thing that can replace it. An outline on Lichess's analysis page fitted the usual card, but the one for a busy Lichess was half as tall, so the chat jumped up. To see what changes after a reload, log the texts and boxes on every frame with an init script: a flash of 0.1 seconds isn't in any picture. When the first picture waits for something, such as storage or a download, let that never answer, and see when the panel first shows.
- Is it right with Black? Until 29 December 2026, the graph and the bar beside the board painted the player's part white with either colour, so Black looked lost when winning. Black's games were in the pictures that were checked, and nobody asked.
- Is it true for the least usual player: one game, no games, no rating, no clock, only wins, an anonymous opponent, the longest name?

**For everyone**

- **Keyboard:** can everything be reached and pressed, in a sensible order, with a focus that can be seen? Where is it after a button goes away? Do we take a key that the site uses, such as the arrows on a board?
- **Screen reader:** does everything have a name and a role? What does it say when something appears by itself? Is anything announced as something to press that isn't? Chrome's own tree shows that, and Playwright's doesn't: start Chromium with `--force-renderer-accessibility`, open `chrome://accessibility` in a second tab, put `*` in its filter, and look for `defaultActionVerb=click` on plain text, which `onClick` alone puts there.
- **Contrast, measured:** 4.5:1 for text, and 3:1 for large text, the edges of controls and the parts of a chart that carry meaning, on the background that they really have, in both themes. Is anything told by colour alone, for someone who can't tell red from green?
- **Touch:** 24 by 24px at the very least, and about 44px for what's pressed often on a phone. Is anything only there on hover?
- **Small and large:** each width at which a part is hidden, because what belongs to it has to go too. On Chess.com, that's the card beside a closed panel, which has no board up to 1350px, and `game.finish()` shows only the open panel. Then 320px wide, 200% zoom, a phone held sideways, and a wide window. The longest Russian text usually breaks first.
- **Settings:** reduced motion, Windows' high-contrast mode (`forced-colors`), and Chrome's minimum font size, which also enlarges text set in px and breaks what zoom doesn't show, such as a fixed height with `overflow: clip`. In an extension scene, open `chrome://settings/fonts` in a second tab, call `chrome.settingsPrivate.setPref("webkit.webprefs.minimum_font_size", 16, "", done)`, then try 18, in wide columns too. For real zoom, call `chrome.settingsPrivate.setDefaultZoom(2)` in `chrome://settings/appearance`.

**Words**

- Short, plain, and about what the player can do. An error says what happened and what to do next. If a text says to press something in the extension, check in its code what can be pressed, and use that word.
- Read the Russian as a Russian player would, not as a translation.

A rough version may not have its tests, or the finishing touches of its keyboard and screen reader, yet. Say what the finished one will need, and don't count it as a mistake.

## Limits

- Change files only in your own worktree, and keep pictures, scenes and a patch of the fixes that you tried in the scratch folder, because the worktree goes when you report. No commits, pushes, publishing or messages to services, and no other agents. Looking up public guidance is fine, without naming the project.
- On the real sites, use only well-known public accounts, a few requests in all, and never try to get round a bot check.
- Leave alone what you didn't start, the user's Brave included. Keep each command to about a minute, and the packages' own Playwright tests to three workers. `capture.mjs` can keep its four.
- Keep to the time that you were given (`date`). At the end, stop your servers and browsers, and undo what you changed in your worktree: a clean one gets removed by itself.

## Report

Start with a verdict in one or two sentences. Then at most 10 findings, the most important first. For each one:

- what the player experiences, and in which state, size, theme and language
- the evidence: what you saw or measured, with the picture's path, or what you only read in the code
- the guideline, if there is one
- the smallest fix, tried if that's quick, with the numbers before and after
- whether this change caused it, or `origin/main` had it before
- **must fix** if someone can't see, read, reach or understand it, or reads it the wrong way, or if it fails WCAG 2.2 at level AA. **Should fix** if it slows them down. **Optional** if it's a matter of taste.

Then say what you checked that's fine, in a short list, and what you couldn't check, such as a real phone or a real screen reader.

## Improve this brief

You're free to propose changes to this brief, to the `review-change` skill and to any script that you used, and the next reviewer gains from it. End your report with up to three, in the words that you'd put there: something that was wrong or missing, a step that cost time and how to save it, a question that found something and isn't here, or one that never does and could go. Only what really happened in this review, and leave the section out if there's nothing. Don't change the files yourself: whoever asked for the review does that.
