---
paths:
  - "**/package.json"
  - "**/package-lock.json"
  - ".github/dependabot.yml"
---

# Dependencies

Dependabot opens security updates, and monthly version updates grouped by package.

- Don't run `npm audit fix --force` in `extensions/chrome`: it downgrades `@crxjs/vite-plugin`. For an alert in a package we don't depend on directly, bump the package that brings it in, or wait for an upstream fix.
- When no release of that package accepts the fixed version, Dependabot opens no pull request, and its run fails with `security_update_not_possible` (`gh api 'repos/{owner}/{repo}/actions/runs?event=dynamic'` lists the runs). Only then use `overrides` in `package.json`, for that one parent, and add below what lets it be removed.
- `extensions/chrome` overrides the `node-html-parser` of `@crxjs/vite-plugin`, because CRXJS 3.0.0 asks for `^7.1.0`, which brings in vulnerable versions of `domutils` and `css-what`. The first version that accepts the fixed ones is 9.0.20. At every CRXJS bump, run `npm view @crxjs/vite-plugin dependencies.node-html-parser`, and remove the override once that asks for `^9.0.20` or later, or prints nothing. Otherwise the override goes on deciding the version.
- CRXJS only runs `node-html-parser` in the dev server, so neither the build nor the tests show whether it still parses pages properly. To check it, run `npm run dev` and open `/src/offscreen/index.html` on that server: its only script has to be `@crx/inline-script/…`, and that script has to import `/src/offscreen/main.js`.
- `@playwright/test` is pinned to an exact version, because the extension's e2e tests run in the Playwright Docker image of that version. Before bumping it, check that `mcr.microsoft.com/playwright:v<version>-noble` has been published.
- A Playwright bump brings a new Chromium, which can change pictures. Dependabot's pull request then stays red until you run `npm run test:e2e:update-snapshots` on its branch and look at every image that changed. If `extensions/chrome/store` changes, the next release will ask for a store listing upload: tell the user that it can be skipped when nothing visible changed.
