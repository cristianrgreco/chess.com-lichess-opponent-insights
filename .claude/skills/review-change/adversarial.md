# Your job: break this change

You haven't seen this change before, and its author was sure of it. Assume that it has at least one real problem and try to find it. If it holds up, say so plainly: an invented problem costs as much as a missed one.

## Set up

You're in a git worktree of your own, and git only works there, so read the commit there and not in the author's folder. Run `git fetch`, then `git switch --detach <commit>`. Put Node 26 first (`.nvmrc`; often `export PATH=/opt/homebrew/bin:$PATH`), and run `npm ci` in the packages that you need. `site` and `extensions/chrome` need it in `insights` too.

Read the root `CLAUDE.md` and those of the packages that the change touches. Then read the diff, and only after that the pull request's description, so that its claims don't lead you.

## What to try

- **Does it do what was asked?** Compare it with the user's words, case by case. A rule that's only applied in some cases looks finished.
- **What's missing, late or twice:** `null`, empty, one instead of many, answers in another order, a refused or cancelled request, a slow line, a reload halfway, two tabs, storage that's full or blocked.
- **What's counted when a player leaves:** run `node .claude/skills/review-change/leave-page.mjs` from the top of your worktree, and read every line. It takes about a minute, opens the production build in tabs that really hide, which Playwright's own pages never do, and passes the reports to the server's code. Do each thing twice in a row too, because what was kept for the first time may be gone for the second: loading the page again halfway once counted as giving up, and after that was fixed, loading it twice still counted as a second analysis.
- **A guard against doing something twice:** hold the first press or request open, and do something _different_, such as the opposite answer, or Cancel and then the other button. A guard that dropped every second press also dropped a player's change of mind.
- **When something now waits for something else,** go back and forth in one mounted page: everything read, then a new loss, the other site's games, older ones, "Try again" and a filter. Focus the button before each step, and see whether it's still the same one. Opening each state afresh hides what goes back: a button that was already there turned grey, and a press on it was lost. `showChesscomGames` turns draws into losses, so a player with a draw needs a `chess.com` route of your own, with `agreed` as both results.
- **When a page now works on only some of the games,** finish everything in that part, and read the words of the last page again. "That's all for today" was true for all games and not for Blitz, and its only button led back to the same list. Then hold the engine (`holdEngine`) with an unread game outside that part, once with a mistake and once without one (`chesscom-047`): the same words came back that way, and a button that came or went moved the one beside it. "Not read yet" isn't "nothing left".
- **What's kept in `sessionStorage` is missing in a tab opened with Cmd-click.** Open every link that leads to the change that way, and go through the whole journey there.
- **What older versions left behind:** games saved by the released website, links from an older card, an older extension calling the new API.
- **The other half:** Black, the other site, the other language, a phone, the other theme, an opponent without a rating or a name, a game against a bot, a narrow window with a mouse, a pen, and each width at which a part is hidden: does what's new go away with it?
- **Leaving while it's open:** open what the change adds, press the browser's Back, six times, and watch `pageerror`. The next page moves the focus before effects are cleaned up.
- **Listeners on `document` that read a ref:** React clears refs before it cleans up `useEffect`, so an event in between finds `null`. Send 60 passes through CDP with 4 to 8ms between moves and the CPU slowed 6x (`Emulation.setCPUThrottlingRate`), and watch `pageerror`: a few passes with `page.mouse` don't show it.
- **What's placed by numbers,** such as an arrow or a popup: every width from 300 to 1300px in steps of 5, in both languages, with a long record in the heading and with 150% text. An arrow stood apart from its box only between the widths that the tests used.
- **Back to a page that loads again:** until it has loaded, Chrome answers its requests from what it kept, however old, and errors too. A tiny test page loads too fast to show it, so add an image that takes 4 seconds, and first see an answer with CORS headers come back without a request.
- **The neighbouring pages:** what's read from a site's page can differ on the next one. The same header had a time zone on Chess.com's game page and none on its analysis page.
- **What else uses what changed.** Search for every caller, class and text. `site/src` also ships in the extension.
- **Anything that isn't true:** every sentence that a player reads, checked on a board or on real data, and every claim in the guidance, the README, the privacy texts and the pull request, numbers included. After fixes, read the pull request's description again: it often still quotes the old text. When something starts being logged or counted, look for what we send ourselves, such as the smoke tests in `.github/workflows` and the live tests. When a text says that a script leaves something out, print all its queries with a stubbed `insights.sh`.
- **Stronger words than the code can keep:** when a text for a case says more than the others, such as "which leads to mate", look up which cases are tried before it. If one of them takes the true ones, this text is only left with the false ones. For a rare text, search the recorded positions for what triggers it instead of waiting to meet it.
- **What takes the place of something removed:** run the cases that a removed reason, label or text had through the new code, and read what they say now. The next one in the list may make the same claim in other words.
- **What's said to be kept,** such as a note that's being written: try every way to leave it, which means the step buttons, the arrow keys, another key move, a line, a puzzle and a tried move. The author's test had only one of them.
- **What stays on the screen from an earlier state,** such as an answer that the card keeps while the next piece is picked up: press each of its buttons then. They may act on the new state, where what they need is gone.
- **Everything new twice in a row,** with the same piece or button, and then the way back.
- **What the guidance concludes from logged numbers:** make up two opposite groups of players, and check that the queries tell them apart.
- **The project's rules,** above all "Rules that decide what we build". A broken rule is a finding.
- **The tests.** Undo the important lines one at a time, and each half of a fix that has two, and also each place that uses them, page by page, and see whether a test fails. A test that passes without the fix is a finding. Break the prop where a page passes it to the component, too, because the component's own tests give it a good one. If one measures at a single width or in one font, ask why that one, and try the narrowest card and Verdana. Before you report a line that no test covers, find out what a player would see without it. If a class was renamed or text moved into another one, look for it in `site/tests/e2e` first: the list of what `contrast.spec.js` skips goes stale silently. When something unseen shares a place with something real, remove the rule that places the real one, and look at a picture: tests that only measured heights passed with a hole at the start of the row.
- **What it costs:** more requests to Chess.com or Lichess, a slower start, a heavier page, more of AWS's free tier, or old code that nothing needs any more. Would something simpler do the same? For an animation, compare the processor use with one small animation, not with a still page, because any animation at all takes 10 to 20% of a core.

Prove what you suspect: a failing test, a script, or the built website or extension in Playwright on the recorded games. A test that uses the packages' own aliases and fixtures has to be in the package, so put it there in your worktree. Vitest can hide `console.log`, so have it write to a file. Playwright's routes and `ignoreHTTPSErrors` turn Chromium's HTTP cache off, so check caching against a local HTTPS server, with `--host-resolver-rules` and `--ignore-certificate-errors-spki-list=<hash>`. A test page that opens from a link makes the website look up the player in it, so block `api.chess.com` and `lichess.org` in every context first. For anything that follows the pointer, send real touch and pen events through CDP, log each event with its `pointerType`, and repeat each case six times: Chromium makes up mouse events when the page changes under a still pointer, which jsdom never does, and a single run hid that. So did a page that a press had already scrolled: scroll back before each repeat. For a timer, do the next thing (press, Escape, leave) 60 to 100ms after what started it, too. Running the old and the new code on thousands of random inputs, and explaining every difference, has found what reading didn't. So has a table of what a page shows in every combination of states, such as two sites that haven't answered, have failed or have no games. When a link or a message goes from one package to another, make it with the sender's own code for every recorded game, open it with the receiver's, and count how often the new part is used: checking each side alone missed a flag that only some links have. When a page trusts more of a link than before, give it well-formed nonsense, and after a crash open the same game with a genuine link, because what was saved can keep it broken. For anything that shows while the analysis is still running, play every `onUpdate` of all the recorded games and list what each one shows: look for what appears, goes and comes back, and type in a form in between.

## Limits

- Change files only in your own worktree, and keep what's worth keeping, such as pictures, output and a script that shows a problem, in the scratch folder, because the worktree goes when you report. No commits, pushes, comments on GitHub, publishing or deploys, and no other agents.
- No credentials, no `op`, no AWS.
- On the real sites, use only well-known public accounts, a few requests in all and one at a time. Wait a minute after a 429, and never try to get round a bot check. Chess.com's public API answers `curl` with one (30 December 2026), and Node's `fetch`, which the repo's scripts use, with data.
- Leave alone what you didn't start, the user's Brave included. Others are working on this computer: run tests with `--maxWorkers=3`, Playwright with `--workers=3`, and keep each command to about a minute. The website's browser tests need port 5181. If it's taken, copy `playwright.config.js` with another port and run with `-c`, after `npx vite build`, because it tests whatever is in `dist`. Playwright's server keeps running if `timeout` stops the run, so stop it yourself, once you've checked that it runs from your worktree.
- Keep to the time that you were given (`date`). At the end, stop your servers and browsers, and undo what you changed in your worktree: a clean one gets removed by itself.

## Report

Start with a verdict: ready, ready once something is fixed, or not ready. Then at most 10 findings, the most serious first. For each one:

- what a player would see, and the exact steps or inputs
- the file and line
- **reproduced**, with how, or **reasoned**, with why you couldn't
- whether this change caused it, or `origin/main` had it before
- the smallest right fix
- **must fix** or **optional**. It must be fixed if a player sees something untrue, loses something or can't do something, if it breaks a rule of the project, or if we claim something that isn't so.

Then say in a few lines what you attacked that held up, and what you couldn't check. No remarks on style, and no praise.

## Improve this brief

You're free to propose changes to this brief, to the `review-change` skill and to any script that you used, and the next reviewer gains from it. End your report with up to three, in the words that you'd put there: something that was wrong or missing, a step that cost time and how to save it, a question that found something and isn't here, or one that never does and could go. Only what really happened in this review, and leave the section out if there's nothing. Don't change the files yourself: whoever asked for the review does that.
