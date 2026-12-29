---
name: merge
description: Merge a pull request after checking it, and follow the deploy it starts to the end. Use when the user says to merge a pull request, or asks what merging one would do or deploy. Merging is the user's decision, so never merge without being told to.
---

# Merge a pull request

Only merge the pull requests that the user has told you to merge. If they only asked what it would do, stop after step 1.

## 1. Find out what merging will do

On `main`, each workflow only runs when the merge changes one of its `on.push.paths`. Compare `gh pr diff <number> --name-only` with those paths in `.github/workflows`, rather than guessing from the title:

- **API** and **Website** deploy at once, then smoke-test themselves. A change in `insights/` deploys the website, and one that only touches `api/README.md` deploys the API.
- A pull request that only touches the extension deploys nothing, unless it changes the picture that the website's home page uses (`extensions/chrome/readme/chesscom-*.png`). It reaches players with the next release.
- A change to `api/github-deploy.yml` isn't deployed by CI. The user deploys it by hand, before merging anything that needs it: see "Changing what deploys may do" in `api/DEPLOYING.md`.

## 2. Check that it's ready

1. **Every check passed on the latest commit:** `gh pr checks <number>`. Look at the whole list, because GitHub only requires the ones in `.github/main-ruleset.json`.
2. **The branch is up to date with `main`.** If `gh pr view <number> --json mergeStateStatus` says `BEHIND`, run `gh pr update-branch <number>` and wait for the checks again. Don't get around it with `--admin`: two pull requests can each pass and still break `main` together, such as when one adds a screenshot of something that the other changes.
3. **It has been reviewed.** Its "Reviews" section names the last commit that the reviewers saw. If the section is missing, or if more than their fixes and merges from `main` came after that commit, use the `review-change` skill first, and tell the user why you're waiting. Its first section says which changes need no review.
4. **Nothing is waiting for something else**, such as a pull request marked to merge once the new extension version is live in the store.

A red pull request from Dependabot may only need new pictures: see `.claude/rules/dependencies.md`.

## 3. Merge it

Take the commit that you checked from `gh pr view <number> --json headRefOid`, so that nothing pushed since then goes in:

```bash
gh pr merge <number> --squash --match-head-commit <sha>
```

GitHub refuses a draft. A pull request stays one until its reviews are done, so check that they are, and then run `gh pr ready <number>`.

## 4. Follow it to the end

1. List what the merge started with `gh run list --commit <merge commit>`, and follow every run to the end, with its deploy and smoke test. If a run that you expected is missing, find out why before reporting.
2. If a deploy or its smoke test failed, find out whether the site or the API still works, and tell the user straight away. "Undoing a deploy" in `site/DEPLOYING.md` says how to go back.
3. After an API or website change, check production with the `check-production` skill.
4. If the merge changed `extensions/chrome/readme/hero.png`, ask the user to upload it as the repo's social preview: see the `update-pictures` skill.

5. Remove the worktrees that the pull request came from: its own, and those of any subagents whose work went into it. Claude Code keeps them for 30 days or longer, at about 400 MB each, because after a squash merge git still sees the branch's commits as unmerged. Find them with `git worktree list`, and leave any that a session is still working in (`ListAgents`). For the one that this session made, use `ExitWorktree`. For the others, run `git worktree remove <path>` from the main checkout, never with `--force`: without it, git refuses when there are changes that aren't committed. Tell the user about any that it refuses.

Then tell the user what's live, and what's waiting for the next release.
