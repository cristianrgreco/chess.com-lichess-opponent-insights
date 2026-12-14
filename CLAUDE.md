# CLAUDE.md

## Comments

Don't add comments: code, JSDoc, config files, workflows or test fixtures. The codebase has almost none, and new code should match by explaining itself through naming and structure. Directives that change behaviour, such as `#!/usr/bin/env node` and `// @vitest-environment node`, are fine.

## ESLint

`npm run lint` must pass in `api/` and `extensions/chrome/`.

Fix violations the way the rule intends, following current best practice. For the React hooks rules, follow the React docs: derive state rather than setting it in an effect, call callback props from effects through `useEffectEvent`, and reset a component's state with a `key`.

Never silence a rule without the user's confirmation. That includes `eslint-disable` comments, turning a rule off or loosening its options, and ignoring files. Raise it with the user first, explaining why the best-practice fix doesn't apply.

## Public repo

Everything here is public, including pull requests, CI logs and CI artifacts. Never commit or post tokens, where they are stored, or usage and user figures.

Playwright traces record request headers. Any test that uses the real `LICHESS_PAT` must set `trace: "off"`, because CI uploads traces when a live test fails.

## Chrome extension

The panels are ordinary elements in the Chess.com and Lichess pages, so the sites' own styles apply to them:

- Chess.com sets sizes on bare elements such as `p`, `ul` and `h2`. The reset at the top of `src/shared/panel.css` undoes this, so add any new element type to it.
- Lichess uses a wider font than the e2e pages do, and its side column can be as narrow as 218px. Leave room around text.
- The e2e pages in `tests/e2e/pages` copy the sites' base styles. If a site changes, update the copy first, then fix what breaks.

The e2e tests can't show how the panels look on the live sites. After changing styles, layout or page scraping, use the `check-real-sites` skill.

When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones.

Label pull requests that add or change features `enhancement`, so the next release is a minor version. Merging to `main` deploys the API, and publishing the draft release submits the extension to the store: leave both to the user.
