---
paths:
  - ".github/**"
  - "extensions/chrome/scripts/release/**"
---

# Workflows and releases

- The ruleset on `main`, in `.github/main-ruleset.json`, requires the jobs that it lists. `.github/SETUP.md` says how to change it, and every other setting of the repository. Don't rename those jobs, and don't limit which pull requests run their workflows: a required check from a workflow that never runs stays pending for ever.
- On `main`, each workflow only runs when a merge changes one of its `on.push.paths`. `CLAUDE.md` files are left out of them, so that changing the guidance deploys nothing.
- Prefer an established action, such as Release Drafter or Dependabot, to custom workflow code or crons.
- A deploy or a release tests its commit again, although the same files have just passed in the pull request. Keep it that way: `needs` is what guarantees that nothing untested goes live, even when an admin merges past the checks. Skipping tests that have passed on the same files (`skip-duplicate-actions`) was looked at on 27 December 2026. It would save two to three minutes for each merge, but it goes by the files of the pull request's branch, while GitHub tests them merged with `main`, and the deploy would then depend on a condition about skipped jobs that only runs on `main`. Make the tests shorter instead.
- Every job runs on the same pinned runner image. Keep runner and action versions the same everywhere, and when changing one, move them all to the latest stable version.
- Jobs that need write permission stay separate from the rest.
- Workflow steps run in the package's folder by default, which doesn't exist before `actions/checkout`, so a step before it needs `working-directory: .`.
- Release Drafter only counts pull requests that touch the `pre-include` paths in `release-drafter.yml`. A file or folder that ships in the extension or changes the store listing has to be there, or its pull requests won't reach the draft release. That includes files in `insights/` and `site/` that the extension uses.
- Pull requests skip `Draft release`, so a new major version of Release Drafter looks green even when it rejects `release-drafter.yml`, as version 8 did. Try it with `dry-run: true`, as below, before merging. Keep `contents: write`, because without it the job can't see the current draft, and says that it would create another.
- To try a job that only runs on `main`, push a temporary branch that removes the job's `if`, using its dry-run mode where it has one. Run it with `gh workflow run <workflow> --ref <branch>`, then delete the branch.
- The release jobs only run against the store, so read a new step's first run closely.
- The extension is opted in to the store's verified CRX uploads, so the store rejects anything not signed with the `CWS_SIGNING_KEY` secret. The release jobs sign `dist` with the runner image's Google Chrome (`--pack-extension`) and upload `dist.crx`, never a zip.
