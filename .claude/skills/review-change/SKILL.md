---
name: review-change
description: Have a change reviewed by agents that haven't seen the work - an adversarial review of every feature and fix, and a UX and accessibility review of everything that players see. Use without being asked, before giving the user a before/after page and before saying that a change is ready, and when asked for a review of a change or a pull request.
---

# Have a change reviewed

The user kept having to ask for these reviews, and nearly every one found something real after the change had been called ready, even in a pull request of 76 lines. So start them yourself (the user, 29 December 2026). Your own check doesn't replace them, because whoever wrote a change reads it the way it was meant.

## 1. Which reviews

- **Adversarial, once it's built:** every feature, fix or refactoring in `api/`, `extensions/chrome/`, `insights/` or `site/`, and every change to what's in AWS or to a workflow that deploys or publishes.
- **UX, twice:** everything that players see, read or press. First on the rough version, before the user gets the before/after page, because they shouldn't have to find what a reviewer would have found. While they're still choosing between directions, such as where something goes, show them the designs first and review the one that they pick (the user, 30 December 2026): a review of the others is wasted. Then on the finished one, because the keyboard, the screen reader and the states without data often only work by then.
- **A new reader, with the first UX review:** a chart, a colour, a symbol or a heading that has to be understood at a glance.

A small change gets a short review, not none. Only these get none: guidance, docs, tests, remade pictures, and dependency updates that need no change of ours. For a new shade, a few pixels or one word, go through the questions in `ux.md` yourself, and say so in the pull request.

## 2. Start them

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

## 3. Deal with what they find

- **Reproduce each finding before you act on it.** Reviewers are wrong at times, and sure of themselves when they are.
- **Fix every "must fix"**, with a test where the root `CLAUDE.md` asks for one, and what's optional if it's cheap and clearly better. An old problem that they came across is worth fixing too: here if it's small, and in a pull request of its own if not.
- **What the user has decided isn't a finding.** If a reviewer has new evidence against it, put that to the user as a question.
- On a before/after page, a fix that changes the design goes on the page. When two answers are both good, show both, with the one that you'd take first.
- **Take over what they propose for their brief or this skill,** if it would have helped other reviews too, in the same pull request. Replace or shorten what's there rather than only adding to it: each reviewer reads all of it before starting. Their word doesn't change what the user decided, such as which changes get a review.

## 4. Know when to stop

Commit the fixes, and start a short second review of them alone: a new `Agent` with the same brief and `isolation: "worktree"`, the findings, the commits of the fixes, and "check these fixes and what they may have broken, and nothing else". Don't send them to the first reviewer with `SendMessage`: its worktree has gone by then, so it would wake up in yours, and `git switch` there would move your branch. For a rough version, checking the fixes yourself is enough, because the finished one gets its own reviews.

Stop when nothing is left that must be fixed. A reviewer can always think of something more, so don't start another full review of the same change for the sake of it. If the second round still finds something that must be fixed in the same place, the approach is probably wrong: rethink it rather than patching it again, and tell the user.

A reviewer's clean worktree goes by itself, but its branch sometimes stays. Delete those of your reviewers that are left with `git branch -d worktree-agent-<id>`.

## 5. Say what came of it

Keep the pull request a draft until the reviews are done. Then give it a section called "Reviews", with:

- which ones there were, and the last commit that they saw
- what they found that's now fixed, in a line each
- what's left, and why
- what they couldn't check, such as a real phone or a game that's being played.

Pull requests are public. So no players' names, and if something is left that someone could abuse, such as a security hole, tell only the user.

Tell the user the same in two or three sentences, starting with what's left. If more code goes in later, for more than what the review found or a merge from `main`, that part needs a review too.
