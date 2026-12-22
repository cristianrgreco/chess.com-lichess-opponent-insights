---
paths:
  - "**/package.json"
  - "**/package-lock.json"
  - ".github/dependabot.yml"
---

# Dependencies

Dependabot opens security updates, and monthly version updates grouped by package.

- Don't run `npm audit fix --force` in `extensions/chrome`: it downgrades `@crxjs/vite-plugin`. For an alert in a package we don't depend on directly, bump the package that brings it in, or wait for an upstream fix.
- `@playwright/test` is pinned to an exact version, because the extension's e2e tests run in the Playwright Docker image of that version. Before bumping it, check that `mcr.microsoft.com/playwright:v<version>-noble` has been published.
- A Playwright bump brings a new Chromium, which can change pictures. Dependabot's pull request then stays red until you run `npm run test:e2e:update-snapshots` on its branch and look at every image that changed. If `extensions/chrome/store` changes, the next release will ask for a store listing upload: tell the user that it can be skipped when nothing visible changed.
