# CLAUDE.md

Keep the guidance up to date as you work: this file, the packages' own, `.claude/rules` and the skills in `.claude/skills`. When you find something the next session would need, such as a rule, a trap or a better way to check a change, add it in the same pull request. Put it where the work is, and here only if it has to be known before opening a file there. Write the rule and its reason, and leave the history to the pull request. Correct anything that turns out to be wrong.

**When the user corrects or questions something that a skill made, change the skill too,** in the same pull request, even if they don't ask. Fixing only this one result means that they have to say it again next time. If the skill has a script, change what the script does rather than adding an instruction to remember, and check the skill's other uses. When it was guidance that led to the mistake, change that instead.

When you've done a lot of work up front that another session would have to do again, such as writing a script, setting something up or working out a check with several steps, suggest to the user that it becomes a skill. Do it before you finish, because the script goes with the session's temporary folder. Look in `.claude/skills` first: adding to a skill that's already there may be enough. Keep the script beside its `SKILL.md`, and say in the description when to use it, because that's all a session sees before it opens the skill.

## Where things are

- `extensions/chrome/`: the Chrome extension, with the panels during a game and the card after it.
- `api/`: the Lambda function that looks up an opponent's games.
- `insights/`: explains a finished game. It returns facts, never sentences.
- `site/`: the website, Chess Game Insights, at chessgameinsights.com.

**Read a package's `CLAUDE.md` before you plan, review or answer a question about it.** It holds most of the rules, and only loads by itself once you open a file there. `extensions/chrome/tests/e2e` has one too. So do AWS, the workflows and releases, and dependency updates, in `.claude/rules`: `aws.md`, `workflows.md` and `dependencies.md`.

Where new code goes:

- What's true about a finished game: `insights/src`. How it's said: `site/src/text`, for the website and the extension's card alike. Only the card's facts without Stockfish are in the extension's `_locales`.
- What the panels say about an opponent: `extensions/chrome/src/shared`. What only one site's page needs: `chesscom/` or `lichess/` beside it.
- Fetching or reading an opponent's games: `api/src/core/<site>`. What's worked out from them, for both sites: `api/src/core/analyse-games.js`.

## Starting

The main checkout is often far behind, and so is the guidance that a session gets from it. Run `git fetch` first, and work in a worktree made from `origin/main`. If `git diff --stat origin/main -- '*CLAUDE.md' .claude` prints anything in the checkout where the session started, read the files it names again from the worktree.

Use Node 26, as `.nvmrc` says, and run npm inside the package. The shell's default `node` may be older, so check `node -v` first: another npm version can rewrite `package-lock.json`.

## Comments

Don't add comments: code, JSDoc, config files, workflows or test fixtures. New code explains itself through naming and structure. Directives that change behaviour, such as `#!/usr/bin/env node` and `// @vitest-environment node`, are fine.

## Checks

`npm run lint`, `npm run format:check` and `npm test` must pass in every package you changed, and in the ones that import from it: `insights/` is used by `site/` and `extensions/chrome/`, and `site/src` by `extensions/chrome/`.

**While you work, only run the test files of what you're changing,** by name. `vitest related` is no shortcut, because it picks most of the website's tests for nearly any file. Run everything once before you push, browser tests included, with what doesn't depend on each other at the same time. Push in a command of its own, once you've read that it all passed. In #236, running everything after each small change took about an hour, and two pushes still had a failing unit test.

Fix lint violations the way the rule intends, following current best practice. For the React hooks rules, follow the React docs: derive state rather than setting it in an effect, call callback props from effects through `useEffectEvent`, and reset a component's state with a `key`.

Never silence a rule without the user's confirmation. That includes `eslint-disable` comments, turning a rule off or loosening its options, and ignoring files. Raise it with the user first, explaining why the best-practice fix doesn't apply.

Unit test anything that can be computed or read from a page's DOM: page scraping, thresholds, texts, layouts as numbers, and messages between the page and the background script. Write a browser test only for what jsdom can't show: the sites' styles on our panels, text that has to fit, animation, Chrome's own APIs, and one journey for each feature. Before adding a screenshot, check that no existing one would change in the same way.

Something that jsdom can't show isn't always worth a browser test, because each one slows down every pull request and can turn flaky. The failure also has to be likely to come back, and to matter to a player: text that's cut off, a control that doesn't work, a panel that breaks the site's page. A small cosmetic fix, such as a hover colour, needs no test: look at it once in a browser, and say so in the pull request. When you do write a regression test, check that it fails without the fix.

**When a player can go back, undo or return to something that was kept, test a rule and not only examples:** let a test do random things in a long row, and check after each one what always has to be true. `random-tries.test.js` in `site` does this for trying moves. One bug there came back three times, each time by steps that nobody had thought of, and this finds it in seconds. Write it before the first review, run it on a broken version to see that it fails, and make each walk repeatable (a seed), so that a failure can be tried again.

## Public repo

Everything here is public, including pull requests, CI logs and CI artifacts. Never commit or post tokens, where they are stored, the AWS account ID, or usage and user figures. The README's users and rating badges are fine, because they only repeat what the store shows to everyone. Google's docs say that the store's user stats count installations, so don't call them active or weekly users. Any Playwright test that uses the real `LICHESS_PAT` must set `trace: "off"`: traces record request headers, and CI uploads them when a live test fails.

`PRIVACY.md` is the privacy policy that the Chrome Web Store listing links to. When a change affects what the extension stores or sends, or what the API logs, update it, the website's own privacy page (the `privacy_` texts in `site/src/text`) and the README's privacy section in the same pull request, and tell the user if the data disclosures in the store dashboard need to change too. A policy isn't enough for sending anything new from the browser: the store also requires the player's consent inside the extension (question 10 of its User Data FAQ), so raise it with the user first.

## Rules that decide what we build

- **The engine only ever reads finished games**, even unseen or on a server. Players could lose their accounts.
- The extension shows nothing about the player's own game while it's on.
- Never hint that an opponent cheated. Lichess forbids it in public, and playing better than usual doesn't show it.
- A wrong insight, or someone else's games shown as the opponent's, is worse than showing nothing.
- The extension reports nothing about its use, because the store requires opt-in consent for that.
- Older versions of the extension call the API and link to the website for days after a release, so change both only in ways that they can cope with.
- Other apps link to the website as `site/LINKING.md` says, and we can't update them, so only ever add optional fields to it. If `site/tests/unit/linking.test.jsx` fails, the change would break those apps: fix the change, not the guide or the test.
- Everything in AWS stays in the free tier. Check the current prices before adding a service, and tell the user what it costs.
- Everything is in English and Russian. Change both together.

## Setup done by hand

Anything that has to be done by hand outside the repo, even once, goes in the setup docs in the same pull request: a command, a dashboard setting, a secret, an email to confirm. Otherwise nobody can set the project up again, or tell what was done.

- Put it in its place among the setup steps, even if the feature is explained elsewhere: "Setting up AWS from scratch" in `api/DEPLOYING.md`, "First-time setup" in `site/DEPLOYING.md`, or "Recreating it" in `extensions/chrome/RELEASING.md`. Settings for the whole GitHub repository go in `.github/SETUP.md`. Someone following only those steps has to end up with everything working.
- Say what shows that it worked.
- Before giving the user a command to run or a setting to change, look for it in those docs. If it isn't there, it was missed, so add it.
- Don't leave the user a job that a command can do, such as a GitHub setting that `gh api` can change. Offer to run it.

## Before making a claim or a proposal

Before telling the user that a service such as the Chrome Web Store, GitHub, AWS, Chess.com or Lichess can't do something, or how it behaves, check its current docs, try it where that's safe, and look at how others do it. Say what you checked and when, and say so when the docs don't cover it.

**When your solution has a gap, look deeper before you show it to the user.** A wait, a guess, a fallback or a "this won't work when…" usually means that you stopped at the first place you looked. Ask where the service itself gets the answer, because if its own page shows something or acts on it, the data is there: read its code, not only its markup. Twice, a fix for Chess.com went out with a limitation, the user asked Claude to look again, and the answer was in the page's own objects. If a gap is still there after that, say what you checked and why it can't be closed.

**The same goes for anything odd that you notice along the way**, such as a slow request, a refused lookup or a check that missed something, even when nobody asked about it. Don't mention it in passing and move on. If it could be ours to fix, find the cause, then propose the fix with what it gains and what it costs, or say what you checked and why there isn't one. "It's rare", "it still works" and "we left it alone before" don't answer that: slow Chess.com lookups looked like the site's doing, and half of them were our own search.

**When you find a better way, move everything to it and remove the old way,** with its code, tests, fixtures and guidance, in the same pull request. Don't add the new way beside the old one, or keep the old one as a fallback: two ways to get the same fact go stale, disagree, and hide each other's bugs. If the new way can't replace the old one everywhere, find out why before settling for both, and tell the user. Before you finish, look for anything that only the old way needed.

Before proposing or changing an insight, a label or a threshold, try it on random players' games with the `try-on-real-games` skill: how often it shows, how often it's wrong, and whether luck alone would show it as often.

Before proposing to remove or replace something that players use, find out why it's there: look in the guidance, the READMEs, and the pull request that added it (`git log -S'<name>'`). If the reason isn't written down, ask the user, then write it where the next session will find it. The Lichess sign-in, for example, is there for Lichess's limits, and the user had to point that out when Claude proposed dropping it.

## Knowing how a change does

**Everything new that players use comes with a way to see, once it's live, whether it's found, where they give up and what goes wrong** (the user, 1 January 2027). Plan it with the design and build it in the same pull request, because what wasn't counted in the first weeks is lost. Write down what you'd want to know a week after the release, and make sure that each answer can be read:

- **Is it found and used?** Count each use, and have something to compare it with, such as everyone who opened that page.
- **Where do they stop?** Count each step, not only the end. Include leaving while they wait, and how long that was.
- **What goes wrong?** Report every failure that a player sees, with what it takes to find the cause. A wait that never ends throws no error, so measure until the answer is on the screen, not until it's there: a card that said "Checking…" for good would have been in no log.
- **Is it better than before?** When a count starts to mean something else, give it a new name or split it, or the two weeks can't be compared.

Then try it: do what a player would, in every order, and compare what was counted with what happened. Two ways to do the same thing once counted differently, and "gave up" came out too high.

- **The website** counts through `receiveReport`: see "Counting what's used" in `site/CLAUDE.md`. **The API** has its logs and metrics (`.claude/rules/aws.md`).
- **The extension can't report anything** (see "Rules that decide what we build"). Use what the card's link and the API's logs already say, and tell the user what nobody will be able to see.
- Add the query to `usage.sh` or `check.sh`, and what the numbers mean to `review-usage` or `check-production`. A count that no script reads is no use.
- Only collect what answers a question, without an ID, and change the privacy texts with it ("Public repo").
- A change that can't be used or fail, such as a wording or a colour, needs none of this.

The pull request has a section "How we'll know", with what to look at, when, and what would make us change it. `review-usage` reads those of the merged ones.

## Showing a change to how something looks or works

Before you build a change to the panels, the card or the website that players would see, make a before/after page with the `show-before-after` skill and give the user its link, without being asked. Build it once they agree. They decide by looking, and versions that were built first had to be redone. Get the UX review below before they see the page.

The skill takes both sides from the real components, on a computer and a phone, in both languages, and plays what moves at its real speed. Don't draw the page by hand: a drawing hides what doesn't fit.

## Having every change reviewed

Use the `review-change` skill without being asked, as part of the work: the user kept having to ask, and nearly every review found something real. This is their standing request to start the agents that it needs.

- **Every feature, fix and refactoring** gets an adversarial review once it's built, by an agent that hasn't seen the work and tries to break it.
- **Everything that players see** gets a UX review too, which includes accessibility: on the rough version, before the before/after page goes to the user, and again on the finished one.

Fix what they find, have the fixes checked, and say in the pull request what came of it. Until then, it stays a draft and isn't ready.

## Before saying that something is ready

Go through it as a player would, from beginning to end, in every place that it shows, and not only the part that you changed. On Chess.com that's the opponent, the end of the game, the card and the next opponent, in each of its modes. A fix for Focus mode was once called ready because the panel worked there, while the card had never shown in it.

- Start the report with anything that doesn't work, even if it's an old problem or in another feature. "It's the same in the released version" explains a gap and doesn't close it, and neither does "it's rare" or "only in old browsers": try to fix each one before you report it, including those that a subagent found. Only list a gap that's left after trying, with what you tried and what closing it would take, so that the user can decide. Four gaps were once listed as "still not working" without a word about that, and all four could be fixed.
- Say which steps were seen working for real and which only in tests. If a step needs the user, such as a live game, it isn't ready until they've tried it.

## Pull requests, merging and releases

`main` only takes pull requests, merged by squashing.

**A pull request does one thing,** with all that belongs to it: its counts, tests, texts and guidance. Put an old bug that takes more than a few lines, a second idea or a clean-up in one of its own, and plan the counts with the design, so that nothing new arrives together with the fixes of a review. #236 had five things in 88 files, and its reviewers kept getting new code to read.

Label those that add or change features `enhancement`, so the next release is a minor version. Say in the pull request what merging it will do, because a merge can deploy the API or the website at once (step 1 of the `merge` skill), and how we'll know how it does ("Knowing how a change does").

Merging and publishing are up to the user. When they say to merge, use the `merge` skill. To release, use `release`, or `release-with-store-listing` when the draft release has store listing changes, adds a language or adds a permission. To see how production is doing after a deploy or release, use `check-production`.

- When a change alters how the panels, the card or the website look, use `update-pictures`.
- After changing the extension's styles, layout or page scraping, use `check-real-sites`: the e2e tests can't show how the panels look on the live sites.
- To open a build for the user to try, use `try-extension-in-brave` or `try-website-in-brave`.
- When a change adds, removes or renames a feature, update the README and the store descriptions with it (`extensions/chrome/CLAUDE.md`).
