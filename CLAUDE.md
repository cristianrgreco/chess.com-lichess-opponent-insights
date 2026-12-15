# CLAUDE.md

Keep this file and the skills in `.claude/skills` up to date as you work. When you find something the next session would need, such as a rule, a trap or a better way to check a change, add it in the same pull request. Correct anything that turns out to be wrong.

## Comments

Don't add comments: code, JSDoc, config files, workflows or test fixtures. The codebase has almost none, and new code should match by explaining itself through naming and structure. Directives that change behaviour, such as `#!/usr/bin/env node` and `// @vitest-environment node`, are fine.

## ESLint

`npm run lint` must pass in `api/` and `extensions/chrome/`.

Fix violations the way the rule intends, following current best practice. For the React hooks rules, follow the React docs: derive state rather than setting it in an effect, call callback props from effects through `useEffectEvent`, and reset a component's state with a `key`.

Never silence a rule without the user's confirmation. That includes `eslint-disable` comments, turning a rule off or loosening its options, and ignoring files. Raise it with the user first, explaining why the best-practice fix doesn't apply.

## Public repo

Everything here is public, including pull requests, CI logs and CI artifacts. Never commit or post tokens, where they are stored, the AWS account ID, or usage and user figures. Build ARNs in `serverless.yml` from `${AWS::AccountId}` and the other pseudo parameters.

Playwright traces record request headers. Any test that uses the real `LICHESS_PAT` must set `trace: "off"`, because CI uploads traces when a live test fails.

## Chrome extension

The panels are ordinary elements in the Chess.com and Lichess pages, so the sites' own styles apply to them:

- Chess.com sets sizes on bare elements such as `p`, `ul` and `h2`. The reset at the top of `src/shared/panel.css` undoes this, so add any new element type to it.
- Both sites use wider fonts than the e2e pages do, most of all in Russian, and the Lichess side column can be as narrow as 212px. Leave room around text.
- The e2e pages in `tests/e2e/pages` copy the sites' base styles. If a site changes, update the copy first, then fix what breaks.

Text has to fit at its longest, not only with the test data:

- Phrases and labels stay on one line in every column width. Only the sign-in, loading and error texts may wrap.
- Opening names can be any length, so they end in an ellipsis, with the full name in `title`.
- `tests/e2e/longest-phrases.spec.js` checks every text in the panels, in both languages and every column width, for opponents that bring out the longest phrases. It widens the text to match the sites' fonts. When adding a phrase, make sure one of its `OPPONENTS` shows the longest form.
- Choose shorter wording before changing the layout. Where Russian still needs more room, give it some with `RESULTS_TEXT_WIDTHS` on Lichess and `:lang(ru)` in the CSS on Chess.com.

All text is in `_locales/en/messages.json` and `_locales/ru/messages.json`, and is read with `t` and `tCount` from `src/shared/i18n.js`:

- Add every message to both languages. Messages that count something need each plural form the language uses: `_one` and `_other` in English, `_one`, `_few` and `_many` in Russian.
- `_one` isn't only for 1: in Russian it also covers 21, 31 and so on. Use a separate message for text about exactly one game.
- Chrome picks the language of the browser, not of the site. Browsers in any other language get English.
- Take Russian chess terms from the sites instead of translating them: Lichess's are in `translation/dest/*/ru-RU.xml` in the `lichess-org/lila` repo, and Chess.com's are in `window.chesscom_translations` on any `chess.com/ru` page. Avoid words for the endgame ("эндшпиль", "окончание") when talking about how a game ended. Say "соперник" for the opponent.
- The store takes the extension's name and short description from these messages. The full description for each language is in `extensions/chrome/store/<language>/description.txt`.
- Opening names come from the sites in English. `src/shared/opening-families/ru.json` translates the main name, such as "Sicilian Defense", and the variation stays in English. Only add names that Chess.com's Russian openings page (`chess.com/ru/openings`) or Russian Wikipedia uses, and leave the rest in English, as Chess.com does. Lichess doesn't translate opening names.
- The e2e tests load a copy of the build with only one language in it, set with `test.use({ extensionLanguage: "ru" })`, because Chromium on macOS ignores language flags.

The results board has 64 squares, so the API looks up 64 games (`NUMBER_OF_GAMES`, once for each site). Change them together. The board shows `games.results` in the order the games were played, newest in the top left.

## API

Check any change to what the API asks Lichess or Chess.com for against the real site, with the live tests or a script, before merging: merging deploys it. Mocks only show what you expect. For example, Lichess sends games in batches of 30, so asking for 64 returns 90. `fetchGames` stops reading at 64.

A Lichess token allows only one game export at a time. The live tests in CI share one token across jobs that run in parallel, so they can make each other slow. Compare timings across runs before blaming a change. Lichess also slows exports from IP addresses it takes for proxies, which some Lambda containers get: see the `check-production` skill.

The e2e tests can't show how the panels look on the live sites. After changing styles, layout or page scraping, use the `check-real-sites` skill.

To see how production is doing after a deploy or release, use the `check-production` skill.

`api/github-deploy.yml` holds what deploys are allowed to do: the deploy role for GitHub Actions and the `chess-analytics-boundary` permissions boundary. CI doesn't deploy it. The user does, by hand, so a change to it has to be deployed before the pull request that needs it merges. The deploy role can only touch resources named `chess-analytics-prod-*` and the `opponent_notes` table. Every IAM role or user in `serverless.yml` needs `chess-analytics-boundary` as its permissions boundary, and can do no more than the boundary allows. A new AWS service, or more access for the Lambda functions or the checks user, needs both changed first.

When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones.

The store listing is in `extensions/chrome/store`, with a description and screenshots for each language. The store screenshot e2e test makes the screenshots. When a change adds, removes or renames a feature, update every language's `description.txt` in the same pull request. The store API can't upload the listing: use the `update-store-listing` skill.

Label pull requests that add or change features `enhancement`, so the next release is a minor version. Merging to `main` deploys the API, and publishing the draft release submits the extension to the store: leave both to the user.
