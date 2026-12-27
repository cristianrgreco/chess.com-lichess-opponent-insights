# API

The Lambda function that looks up an opponent's last games and returns how they play. `README.md` has the reference, and how it's built and monitored. For `serverless.yml`, metrics or anything else in AWS, read `.claude/rules/aws.md` too.

- `src/core/<site>`: `fetch-*.js` asks the site, and `parse-*.js` reads its answers into the same shape for both sites, without any requests.
- `src/core/analyse-games.js`: turns those games into analytics, once for both sites.
- `src/core/upstream.js`: every request to a site, with its timeouts. `src/handlers`: checks the request, and turns failures into errors.

## Asking Chess.com and Lichess

- Check any change to what the API asks for against the real site, with the live tests or a script, before merging: merging deploys it. Mocks only show what you expect. For example, Lichess's game export is one streamed response that can hold more games than asked for: asking for 64 streams 90. `fetchGames` stops reading at the 64th game.
- Every request that the API makes to the sites names the app and our website in its `User-Agent` (`upstream.js`). Lichess's API docs require one, and Chess.com uses the contact details in it to get in touch before blocking an app (both read on 22 December 2026).
- API Gateway ends a request after 29 seconds with a 504 that the extension can't read. `timeouts.deadlineMs` stays below that, and each upstream timeout below the deadline.

Both sites limit how much we can ask for, and all our players share the API's addresses, so it asks a site for one thing at a time. Read the limits again before changing who sends a request, how many go at once, or whether a token goes with it. On 22 December 2026 they were:

- **Lichess** counts game exports by account when a token is sent, 3 at once, and by IP address when it isn't, 2 at once (`download` in `Limiters.scala`, in `lichess-org/lila`). So the sign-in gives each player their own limit. That's new: the code changed on 22 December 2026 (commit `199482d8`), and until then an address could only have 2 at once whether or not a token was sent. We only read the code, so we don't know when it reached lichess.org. It sends 30 games a second with a token and 25 without. Its API docs ask for one request at a time, and for a minute's wait after a 429.
- **Lichess also slows exports** from IP addresses it takes for proxies, which some Lambda containers get: see the `check-production` skill.
- **Chess.com** needs no sign-in, and has no token to send. Requests sent one after another are unlimited, but any sent in parallel may get a 429, and unusual activity can get the app blocked ("Rate Limiting" in its [API docs](https://www.chess.com/news/view/published-data-api)).

## Reading what they answer

- **Only the games are essential.** When something else can't be fetched, such as ratings, a puzzle rating or a month of games, carry on: log `Continuing without …` and return `null` for it, and the panel shows "–". Two failures are different:
  - A rejected token (401) fails a Lichess lookup wherever it comes up, because the player has to connect again.
  - After a timeout or a 429 (`shouldStopAsking`), don't ask that site for anything else that the panel can do without. The next request would probably keep the player waiting too, and Lichess wants a minute's rest after a 429.
- **What arrived before an export stopped is only used for the accuracy.** An average says how many games it's from. The main export still fails: the panel would show 40 games as "Last 40 games" on a board with empty squares, just as it does for someone who has only played 40. Even at the speed of an address that Lichess slows, all 64 arrive within the limit.
- Few games are analysed: about 14% on Chess.com and 9% on Lichess (December 2026). So the accuracy counts both colours: every game of that type in the months that the API reads anyway on Chess.com, and one more export on Lichess, of analysed games from the last six months. Lichess sends 30 games a second, so every game that it asks for keeps the player waiting:
  - **Both colours have to weigh in, however much the opponent analyses**: the user chose an average over both. So it always asks for at least five games, and for what's missing to make 15. The average is over 15 at most, so the latest ten of this colour and five of the other. Averaging all 39 of one player's with those five would be slightly closer to their overall accuracy (typically 1.3 points off against 2.0), but leave the other colour a ninth of the weight.
  - It asks for the other colour, because it has this one's latest. With fewer than five of this one it asks for both, so that the other doesn't outweigh it, and older games count as well.
  - In four runs of 75 analysed games, the average of 15 was typically 1.7 points from the average of all 75, against 2.6 with 10 games and 1.3 with 20 (December 2026).
  - It goes last and gets three seconds, because the panel can do without it.
- Let the games decide whether a player exists. The other endpoints also answer 404 for players who do.
- Chess.com leaves out `best` for some players, mostly those with under 10 games at that speed (68 of 525 ratings on 27 December 2026). Their peak is `null`, never an estimate, because the panel would show it as a fact. `best` is the best rating reached by a win, not always the highest, so the peak is also `null` when `best` is below the current rating (2 of those 525).
- **A streak counts all their games at that speed, in both colours, rated or not.** Counted from the games of one colour, only 7 of 27 "Tilt" were real. On Lichess it's `stat.resultStreak` in `/perf`, which counts the same games as an export without `rated` and `color`. On Chess.com it's counted from the months that the API reads anyway. It's `null` when it can't be known, never a guess from one colour:
  - Chess.com can answer with an old month: for 2 of 9 players who had played within the hour, it was 12 minutes and 4 hours behind their `/stats`, and asking again gave the same one (27 December 2026). So there's no streak when `last.date` in `/stats` is later than the newest game. `last.date` counts unrated games too, and was otherwise the end of the newest game to the second.
  - Lichess only works out these stats when someone signed in opens a player's page for that speed, and until then answers 0 for all of them, `count.all` included. Our request doesn't count: `computeIfNeeded` in `lila` is only true for a player's own token. All 40 arena players that we asked for had them (27 December 2026).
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
- The jobs in CI share one token and run in parallel, so they can make each other slow. Compare timings across runs before blaming a change. A runner can also have an address that Lichess slows, and then every lookup in that run takes 11 seconds or more.
- Locally, a password manager's CLI waits for the user to approve reading the token and gives up after about a minute, so warn them before running it.
- A new test player has to be added to `TEST_PLAYERS` in `src/handlers/lookup-metrics.js` and to the queries in the `check-production` skill, or the tests count as real lookups.
