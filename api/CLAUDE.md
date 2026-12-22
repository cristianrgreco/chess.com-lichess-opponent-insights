# API

The Lambda function that looks up an opponent's last games and returns how they play. `README.md` has the reference, and how it's built and monitored. For `serverless.yml`, metrics or anything else in AWS, read `.claude/rules/aws.md` too.

- `src/core/<site>`: `fetch-*.js` asks the site, and `parse-*.js` reads its answers into the same shape for both sites, without any requests.
- `src/core/analyse-games.js`: turns those games into analytics, once for both sites.
- `src/core/upstream.js`: every request to a site, with its timeouts. `src/handlers`: checks the request, and turns failures into errors.

## Asking Chess.com and Lichess

- Check any change to what the API asks for against the real site, with the live tests or a script, before merging: merging deploys it. Mocks only show what you expect. For example, Lichess's game export is one streamed response that can hold more games than asked for: asking for 64 streams 90. `fetchGames` stops reading at the 64th game.
- Ask a site for one thing at a time. Lichess limits how many exports an account runs at once, and Chess.com may answer 429 to requests sent in parallel. Lichess also slows exports from IP addresses it takes for proxies, which some Lambda containers get: see the `check-production` skill.
- Every request that the API makes to the sites names the app and our website in its `User-Agent` (`upstream.js`). Lichess's API docs require one, and Chess.com uses the contact details in it to get in touch before blocking an app (both read on 22 December 2026).
- API Gateway ends a request after 29 seconds with a 504 that the extension can't read. `timeouts.deadlineMs` stays below that, and each upstream timeout below the deadline.

## Reading what they answer

- **Only the games are essential.** When something else can't be fetched, such as ratings, a puzzle rating or a month of games, carry on: log `Continuing without …` and return `null` for it, and the panel shows "–". Lichess's `/perf` is stricter: only a 404 is passed over, because that's how Lichess hides the ratings of players who broke its rules.
- Let the games decide whether a player exists. The other endpoints also answer 404 for players who do.
- Lichess gives players a default rating, usually 1500, at speeds they've never played. Check the number of games before counting it as a rating.
- When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones.

## Changing what it returns

Merging an API change deploys it at once, but a new extension version reaches players only after the store review, and older versions keep calling the API for days or longer. So:

- Keep changes additive. Remove or rename an endpoint or a field only once the version that stops using it is live and the logs show the old calls have stopped. Fields that the current extension ignores, such as `games.results`, are there for older versions.
- What every response must satisfy is in `tests/support/expect-valid-analytics.js`, which the unit and live tests share. Extend it with the response.
- New extension code must cope with a response that doesn't have a new field yet, because the extension's live tests run against the deployed API.
- Update the reference in `README.md` when a parameter, a field or an error changes.
- What the API logs has to match `PRIVACY.md`.

## Live tests

Pull requests don't run them. To run them with CI's Lichess token, push the branch and run `gh workflow run live.yml --ref <branch>`, then find the run with `gh run list --workflow live.yml --branch <branch> --limit 1`.

- The API job tests the branch's own code against the real sites. The deployed-API test and the extension's live tests call the deployed API, so they fail on anything that isn't deployed yet.
- The jobs in CI share one token and run in parallel, so they can make each other slow. Compare timings across runs before blaming a change.
- Locally, a password manager's CLI waits for the user to approve reading the token and gives up after about a minute, so warn them before running it.
- A new test player has to be added to `TEST_PLAYERS` in `src/handlers/lookup-metrics.js` and to the queries in the `check-production` skill, or the tests count as real lookups.
