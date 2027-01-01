---
name: review-change
description: Have a change reviewed by agents that haven't seen the work - an adversarial review of every feature and fix, a UX and accessibility review of everything that players see, and AI players of four levels who judge the built website when it explains or advises in a new way. Use without being asked, before giving the user a before/after page and before saying that a change is ready, and when asked for a review of a change or a pull request.
---

# Have a change reviewed

The user kept having to ask for these reviews, and nearly every one found something real after the change had been called ready, even in a pull request of 76 lines. So start them yourself (the user, 29 December 2026). Your own check doesn't replace them, because whoever wrote a change reads it the way it was meant.

## 1. Which reviews

- **Adversarial, once it's built:** every feature, fix or refactoring in `api/`, `extensions/chrome/`, `insights/` or `site/`, and every change to what's in AWS or to a workflow that deploys or publishes.
- **UX, twice:** everything that players see, read or press. First on the rough version, before the user gets the before/after page, because they shouldn't have to find what a reviewer would have found. Then on the finished one, because the keyboard, the screen reader and the states without data often only work by then.
- **A new reader, with the first UX review:** a chart, a colour, a symbol or a heading that has to be understood at a glance.
- **Players of four levels, once it's built:** a new kind of explanation or advice on the website, or several new features at once. They use the built site with a real player's games, and say what's false, useless or missing at their level. It costs the most, about 25 minutes of four agents, so leave it out for anything smaller. In #250, three new parts were taken out because of what they said.

A small change gets a short review, not none. Only these get none: guidance, docs, tests, remade pictures, and dependency updates that need no change of ours. For a new shade, a few pixels or one word, go through the questions in `ux.md` yourself, and say so in the pull request.

## 2. Start them

Start once the code is whole, counts included, and everything passes: what's added later needs a review of its own. A page with undo or kept state has its random walk by then ("Checks" in the root `CLAUDE.md`). Pictures and the pull request's description can wait: do them while the reviewers read, and tell the reviewers that they're still to come.

Commit first, so that everyone looks at the same code. Then start all the reviews that are due in one message, each as an `Agent` of the type `general-purpose` with `isolation: "worktree"`. If the change is large in more than one package, give each package its own adversarial reviewer. Pass them this, filled in:

```
Read <this worktree>/.claude/skills/review-change/adversarial.md (or ux.md) and do what it says.
The change: git diff <base>...<commit>
What it's for: <the problem, and what the user asked for or decided, in their words>
Look hardest at: <two to five places where parts meet, or where you had doubts>
To get there: <for UX: the folder with the before/after page and its scene files>
Scratch folder: <$CLAUDE_JOB_DIR/tmp/review-something, as a full path>
Time: <10 minutes for a small change, 30 for a large one>
```

`<base>` is `origin/main`, or the branch that the change builds on. Give them the user's words: the worst mistake in #202 was that the code did only half of what the user had asked for, and its reviewer didn't notice. Don't tell them that it works, that the tests pass or what you think of it: a reviewer tends to confirm what it's told.

The built-in `code-review` skill isn't enough here: that was the reviewer in #202, and it found one of four problems.

**The new reader** gets two or three pictures of the new version, with White and with Black, and nothing else: no explanation, no folder of the project, and file names such as `a.png`. "You're a chess player rated about 1200, and see this for the first time. What does it tell you, how sure are you, and what was slow or confusing? What would you press or point at, and what do you expect to happen?" Compare the answers with the truth. One misread two of five small graphs, which nobody who knew the design had noticed.

**The players** need the website running with real games. Start this in the background from the top of your worktree, after `npm ci` in `site`, `insights` and `extensions/chrome`, and stop it once all four have reported:

```bash
node .claude/skills/review-change/start-players.mjs "$CLAUDE_JOB_DIR/tmp/players"
```

It builds your last commit (`--commit` for another), finds a beginner, a club player, a strong player and a master on Chess.com and Lichess, and prints each one's rating and "Ready", usually after a minute or two. If a site stops answering, run it again: it goes on where it was. The folder names real players, so it stays outside the repo, and their names out of the pull request. Then start one `Agent` of the type `general-purpose` for each level, without `isolation`, because they only read:

```
Read <this worktree>/.claude/skills/review-change/player.md and do what it says.
You play as: <level>, <the line that the script printed>
Folder: <the players' folder, as a full path>
What's new: <each new part in a few neutral words, where it shows, and for whom>
Time: 25 minutes
```

To have fixes judged, run the script again with the same folder: it keeps the players, and forgets what the site had remembered about them. Two levels are enough then: in #250, the club player and the master found three more wrong sentences.

## 3. Deal with what they find

- **Reproduce each finding before you act on it.** Reviewers are wrong at times, and sure of themselves when they are.
- **A finding is one example of a fault.** Before you fix it, write down the rule that it breaks, such as "the card only keeps an answer while a piece is in hand". Then look for every other way to break that rule, with a test that tries many, and fix the cause in one place. Five of the seven bugs that the later rounds of #236 found were ones from the round before, reached by other steps.
- **Fix every "must fix"**, with a test where the root `CLAUDE.md` asks for one, and what's optional if it's cheap and clearly better. An old problem that they came across is worth fixing too: here if it's small, and in a pull request of its own if not.
- **What the user has decided isn't a finding.** If a reviewer has new evidence against it, put that to the user as a question.
- On a before/after page, a fix that changes the design goes on the page. When two answers are both good, show both, with the one that you'd take first.
- **Take over what they propose for their brief or this skill,** if it would have helped other reviews too, in the same pull request. Replace or shorten what's there rather than only adding to it: each reviewer reads all of it before starting. Their word doesn't change what the user decided, such as which changes get a review.

## 4. Decide whether another round is needed

There's no fixed number of rounds (the user, 1 January 2027): the third round of #236 still found two bugs that a player could have met. What the last round found, and what its fixes changed, decides:

- **Another round** when a fix changed how something works, or added code that no reviewer has seen.
- **None** when only words changed, or when each fix is a few lines, the reviewer's own steps now pass, and a test covers the rule that was broken. Queries and what the guidance says about them count as words: check those yourself.
- **The same fault again, by another route:** stop fixing it where it shows. The approach is wrong, so rebuild that part until the fault can't happen, and tell the user.

So the way to fewer rounds is better fixes, not stopping early. A reviewer can always think of something more, so don't start another full review of the same change for the sake of it.

Each round is smaller than the last: one new `Agent` for all the fixes, with `isolation: "worktree"`, `adversarial.md`, and `ux.md` too if players see them, the findings with the rule behind each, the commits of the fixes, 10 minutes, and "check these fixes and what they may have broken, and nothing else". Don't send them to the first reviewer with `SendMessage`: its worktree has gone by then, so it would wake up in yours, and `git switch` there would move your branch. For a rough version, checking the fixes yourself is enough, because the finished one gets its own reviews.

When you start a third round or a later one, tell the user what the last one found, how a player would meet it, and what makes this one necessary. Go on without waiting for an answer, but they may prefer to take the rest as it is.

A reviewer's clean worktree goes by itself, but its branch sometimes stays. Delete those of your reviewers that are left with `git branch -d worktree-agent-<id>`.

The counts are part of the change: a reviewer who finds that something is counted wrongly, or that nobody would notice when it breaks, has found something that must be fixed.

## 5. Say what came of it

Keep the pull request a draft until the reviews are done. Then give it a section called "Reviews", with:

- which ones there were, and the last commit that they saw
- what they found that's now fixed, in a line each
- what's left, and why
- what they couldn't check, such as a real phone or a game that's being played.

Pull requests are public. So no players' names, and if something is left that someone could abuse, such as a security hole, tell only the user.

Tell the user the same in two or three sentences, starting with what's left. If more code goes in later, for more than what the review found or a merge from `main`, that part needs a review too.
