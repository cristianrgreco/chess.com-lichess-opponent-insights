# CLAUDE.md

Keep this file and the skills in `.claude/skills` up to date as you work. When you find something the next session would need, such as a rule, a trap or a better way to check a change, add it in the same pull request. Correct anything that turns out to be wrong.

## Node

Use Node 26, as `.nvmrc` says. The shell's default `node` may be older, so check `node -v` before running npm: `engines` requires 26, and another npm version can rewrite `package-lock.json`.

## Comments

Don't add comments: code, JSDoc, config files, workflows or test fixtures. The codebase has almost none, and new code should match by explaining itself through naming and structure. Directives that change behaviour, such as `#!/usr/bin/env node` and `// @vitest-environment node`, are fine.

## ESLint

`npm run lint` must pass in `api/` and `extensions/chrome/`.

Fix violations the way the rule intends, following current best practice. For the React hooks rules, follow the React docs: derive state rather than setting it in an effect, call callback props from effects through `useEffectEvent`, and reset a component's state with a `key`.

Never silence a rule without the user's confirmation. That includes `eslint-disable` comments, turning a rule off or loosening its options, and ignoring files. Raise it with the user first, explaining why the best-practice fix doesn't apply.

## Public repo

Everything here is public, including pull requests, CI logs and CI artifacts. Never commit or post tokens, where they are stored, the AWS account ID, or usage and user figures. Build ARNs in `serverless.yml` from `${AWS::AccountId}` and the other pseudo parameters.

Playwright traces record request headers. Any test that uses the real `LICHESS_PAT` must set `trace: "off"`, because CI uploads traces when a live test fails.

## Other services

Before telling the user that a service such as the Chrome Web Store, GitHub, AWS, Chess.com or Lichess can't do something, or how it behaves, check its current docs, try it where that's safe, and look at how others do it. Say what you checked and when, and say so when the docs don't cover it.

## Chrome extension

The panels are ordinary elements in the Chess.com and Lichess pages, so the sites' own styles apply to them:

- Chess.com sets sizes on bare elements such as `p`, `ul` and `h2`. The reset at the top of `src/shared/panel.css` undoes this, so add any new element type to it.
- Both sites use wider fonts than the e2e pages do, most of all in Russian, and the Lichess side column can be as narrow as 212px. Leave room around text.
- The e2e pages in `tests/e2e/pages` copy the sites' base styles. If a site changes, update the copy first, then fix what breaks.

Both sites are translated into many languages, including their placeholders, page titles and game types. Recognise pages and read data from what isn't translated, such as URLs, classes, `data-` attributes and the clock, never from words or lists of words. When changing page scraping, add a unit test with the page in another language.

Not every opponent is a player whose games can be looked up. Looking up the wrong name is worse than showing nothing, because the panel then shows someone else's games as if they were the opponent's:

- **Chess.com bots** look like players: the page shows the bot's display name, such as "Grook" or "Gotham Chess", where the username goes, with a country flag. Many one-word bot names are also real accounts. Only the path tells them apart: bot games are at `/game/computer/<id>`, and the panel does nothing there.
- **Chess.com guests** are `Guest` and digits, with no flag. The panel does nothing for them.
- **Chess.com's placeholder** shows while it looks for an opponent: "Opponent" in the page's language, with no flag. The panel waits for the real name.
- **Anything else on Chess.com** that can't be a username (letters, digits, `_` and `-`) isn't looked up either.
- **Lichess** gives the username in the profile link's `href`, so the panel never reads a display name. Lichess bots are accounts with the BOT title and real games, so they're looked up like players. An opponent without a profile link isn't looked up.

Keep the unit and e2e tests for each of these passing when changing how the panels find the opponent, and add one for any new kind. `test:e2e:sites` only opens a game between players, so check bot games as the `check-real-sites` skill describes. In production, a real player's 400 or 404 for a name that isn't a username usually means a new kind of opponent has got through.

The panels sit next to a game in progress:

- They must read at a glance. Animations that reveal data are short and run once, data never waits for an animation, and `prefers-reduced-motion` stops them all (at the end of `src/shared/panel.css`).
- Colours come from the sites' CSS variables, so every theme works: light and dark on Chess.com, and light, dark and transparent on Lichess. Keep text contrast accessible.
- The Chess.com panel fits a window 720px tall without scrolling.
- Keep the two sites' panels consistent with each other.
- When there's nothing useful to show, such as for a guest or an unsupported game type, show nothing rather than adding a message.

Text has to fit at its longest, not only with the test data:

- Phrases and labels stay on one line in every column width. Only the loading and error texts may wrap.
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

The results board has 64 squares, so the extension looks up 64 games (`NUMBER_OF_GAMES`, once for each site). Change them together. The board shows `games.results` in the order the games were played, newest in the top left.

The e2e tests:

- Screenshot baselines can't be merged by hand. On a merge conflict in them, take either side, run `npm run test:e2e:update-snapshots`, and look at the changed images.
- To run one test in Docker, build first and name it: `npx vite build && node scripts/e2e-docker.mjs lichess.spec --grep "<title>"`, adding `--update-snapshots` to update its baselines. `scripts/e2e-docker.mjs` neither builds nor leaves out the `@live`, `@timing` and `@sites` tests on its own.
- The panels animate when data arrives and when the tab changes. A test that measures positions or sizes must call `page.emulateMedia({ reducedMotion: "reduce" })` first; screenshot assertions already stop animations. Run a new test with `--repeat-each 2` to catch flakiness.
- They mock the sites' APIs. `api.userAnalytics` takes the analytics a lookup should produce, and `tests/support/site-responses.js` turns them into Chess.com and Lichess responses, so the extension's own fetching and parsing runs. The analytics must be ones real games can produce, such as a streak no longer than the games: the mock throws otherwise. `tests/unit/analytics/site-responses.test.js` checks that the recorded analytics in `tests/e2e/data` read back the same.
- Check that a new regression test fails without the fix.
- `@playwright/test` is pinned to an exact version, because the tests run in the Playwright Docker image of that version. Before bumping it, check that `mcr.microsoft.com/playwright:v<version>-noble` has been published.

The store listing is in `extensions/chrome/store`: a description and screenshots for each language, and a promo tile. The store screenshot e2e test makes the images. When a change adds, removes or renames a feature, update every language's `description.txt` in the same pull request. The store API can't upload the listing: see the `release-with-store-listing` skill.

## Fetching games

The extension asks the sites for the opponent's games itself, from the content script, with the code in `src/analytics`. On Lichess pages, `lichess.org/api` is same-origin, and `api.chess.com` allows any origin, so this needs no permission. Adding a permission makes the store warn every player and can disable the extension until they accept, so don't.

Lichess needs no token from a browser. It allows two game exports at a time per IP address and per signed-in account, and sends 25 games a second without OAuth against 30 with it. It answers 404 to requests without a User-Agent, which browsers always send but Node's `fetch` doesn't, so scripts that call it must set one. It also slows exports from IP addresses it takes for proxies, VPNs included.

Check any change to what the extension asks the sites for against the real sites with `npm run test:live`, before merging. Mocks only show what you expect. The live tests run `src/analytics` in Node with a User-Agent that names this project, as both sites ask of scripts, and send the page's `Origin` so they also check CORS.

Automated browsers can't reach the sites' APIs. Lichess answers 404 to `HeadlessChrome`, among the User-Agents it takes for crawlers (`crawlerMatcher` in lila's `HttpFilter.scala`), and Chess.com's Cloudflare answers headless Chromium with a 403 challenge and no CORS header. Never disguise a browser to get past them. Real data in a real browser is checked by hand before each release, in the user's own Chrome with `dist` loaded unpacked.

## API

The API in `api/` did the fetching before the extension did, and only older versions of the extension still call it. Once the `check-production` skill shows no more calls, delete `api/`, its workflows and the AWS stack. Until then, `api/src/core` and `extensions/chrome/src/analytics` are copies: make a fix to the sites' code in both, with its tests.

Check any change to what the API asks Lichess or Chess.com for against the real site, with the live tests or a script, before merging: merging deploys it. Mocks only show what you expect. For example, Lichess's game export is one streamed response that can hold more games than asked for: asking for 64 streams 90. `fetchGames` stops reading at the 64th game.

Pull requests don't run the live tests. To run them with CI's Lichess token, push the branch and run `gh workflow run live.yml --ref <branch>`, then find the run with `gh run list --workflow live.yml --branch <branch> --limit 1`. The API job tests the branch's own code against the real sites. The deployed-API test calls the deployed API, so it fails on anything that isn't deployed yet. Locally, a password manager's CLI waits for the user to approve reading the token and gives up after about a minute, so warn them before running it.

Lichess allows two game exports at a time per account, whatever its error message says. The API's live tests in CI share one token across jobs that run in parallel, so they can make each other slow. Compare timings across runs before blaming a change. Lichess also slows exports from IP addresses it takes for proxies, which some Lambda containers get: see the `check-production` skill.

The e2e tests can't show how the panels look on the live sites. After changing styles, layout or page scraping, use the `check-real-sites` skill.

To see how production is doing after a deploy or release, use the `check-production` skill.

`api/github-deploy.yml` holds what deploys are allowed to do: the deploy role for GitHub Actions and the `chess-analytics-boundary` permissions boundary. CI doesn't deploy it. The user does, by hand, so a change to it has to be deployed before the pull request that needs it merges. The deploy role can only touch resources named `chess-analytics-prod-*`. Every IAM role or user in `serverless.yml` needs `chess-analytics-boundary` as its permissions boundary, and can do no more than the boundary allows. A new AWS service, or more access for the Lambda functions or the checks user, needs both changed first. Setting AWS up from scratch is under "Deploying" in `api/README.md`.

When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones.

Merging deploys the API at once, but a new extension version reaches players only after the store review, and older versions keep calling the API for days or longer. So:

- Keep API changes additive. Remove or rename an endpoint or a field only once the version that stops using it is live and the logs show the old calls have stopped.
- New extension code must cope with a response that doesn't have a new field yet, because the extension's live tests run against the deployed API.
- Removing a resource from `serverless.yml` deletes it on the next deploy, data included. To see what a change to `serverless.yml` will do, package it on `main` and on your branch, and compare the `Resources` in `cloudformation-template-update-stack.json`. Packaging works offline with dummy credentials: `env -u AWS_PROFILE AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=x npx serverless package --stage prod --package <dir>`.

API Gateway ends a request after 29 seconds with a 504 that the extension can't read. `timeouts.deadlineMs` in `api/src/core/upstream.js` stays below that, and each upstream timeout below the deadline.

`fetchUserAnalytics` has 512 MB for the CPU that comes with it, not for the memory: Lambda gives CPU in proportion to memory, and in a test lookups took a quarter of the time they took with 128 MB. Low memory use is no reason to lower it.

## Pull requests, CI and releases

`main` only takes pull requests, merged by squashing. The jobs named `Test`, `Unit tests` and `E2E tests` must pass, so don't rename them, and don't limit which pull requests run their workflows: a required check from a workflow that never runs stays pending for ever.

Label pull requests that add or change features `enhancement`, so the next release is a minor version. Merging to `main` deploys the API, and publishing the draft release submits the extension to the store: leave both to the user. To release, follow the `release` skill, or `release-with-store-listing` when the draft release has store listing changes or adds a language.

When the user says to merge, check that every check passed on the pull request's latest commit, merge with `gh pr merge <number> --squash --match-head-commit <sha>`, and follow the deploy and its smoke test to the end.

Release Drafter only counts pull requests that touch the `pre-include` paths in `.github/release-drafter.yml`. When adding a file or folder under `extensions/chrome` that ships in the extension or changes the store listing, add it there, or its pull requests won't reach the draft release.

Prefer an established action, such as Release Drafter or Dependabot, to custom workflow code or crons. Every job runs on the same pinned runner image. Keep runner and action versions the same everywhere, and when changing one, move them all to the latest stable version. Jobs that need write permission stay separate from the rest.

Workflow steps run in `extensions/chrome` or `api` by default, which don't exist before `actions/checkout`, so a step before it needs `working-directory: .`. The release jobs only run against the store, so read a new step's first run closely.

The extension is opted in to the store's verified CRX uploads, so the store rejects anything not signed with the `CWS_SIGNING_KEY` secret. The release jobs sign `dist` with the runner image's Google Chrome (`--pack-extension`) and upload `dist.crx`, never a zip.

To try a job that only runs on `main`, push a temporary branch that removes the job's `if`, using its dry-run mode where it has one. Run it with `gh workflow run <workflow> --ref <branch>`, then delete the branch.

Dependabot opens security updates and monthly grouped version updates. Don't run `npm audit fix --force` in `extensions/chrome`: it downgrades `@crxjs/vite-plugin`. For an alert in a package we don't depend on directly, bump the package that brings it in, or wait for an upstream fix.
