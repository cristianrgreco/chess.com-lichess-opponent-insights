# CLAUDE.md

Keep this file and the skills in `.claude/skills` up to date as you work. When you find something the next session would need, such as a rule, a trap or a better way to check a change, add it in the same pull request. Correct anything that turns out to be wrong.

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

Text has to fit at its longest, not only with the test data:

- Phrases and labels stay on one line in every column width. Only the sign-in, loading and error texts may wrap.
- Opening names can be any length, so they end in an ellipsis, with the full name in `title`.
- When adding or changing a phrase, add its longest form to the "longest phrases" e2e test. Measuring an element's text needs one range over the whole element, because React splits `lost last {count}` into several text nodes.

The results board has 64 squares, so the API looks up 64 games (`NUMBER_OF_GAMES`, once for each site). Change them together. The board shows `games.results` in the order the games were played, newest in the top left.

## API

Check any change to what the API asks Lichess or Chess.com for against the real site, with the live tests or a script, before merging: merging deploys it. Mocks only show what you expect. For example, Lichess sends games in batches of 30, so asking for 64 returns 90. `fetchGames` stops reading at 64.

A Lichess token allows only one game export at a time. The live tests in CI share one token across jobs that run in parallel, so they can make each other slow. Compare timings across runs before blaming a change.

The e2e tests can't show how the panels look on the live sites. After changing styles, layout or page scraping, use the `check-real-sites` skill.

When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones.

The store listing's description and screenshots are in `extensions/chrome/store`. When a change adds, removes or renames a feature, update `description.txt` in the same pull request. The store API can't upload the listing: use the `update-store-listing` skill.

Label pull requests that add or change features `enhancement`, so the next release is a minor version. Merging to `main` deploys the API, and publishing the draft release submits the extension to the store: leave both to the user.
