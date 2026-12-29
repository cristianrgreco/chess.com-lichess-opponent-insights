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
- **Lichess's front server also refuses bursts**, with a 429 in HTML instead of JSON: the 4th to 8th export within 0.6 seconds, even when each had ended before the next began, and the 15th within 35 seconds when whole lookups followed each other (29 December 2026). One lookup makes three to five. A script that looks up many players needs a second or more between requests, and a minute's rest after a refusal.
- **Lichess also slows exports** from IP addresses it takes for proxies, which some Lambda containers get: see the `check-production` skill.
- **Chess.com** needs no sign-in, and has no token to send. Requests sent one after another are unlimited, but any sent in parallel may get a 429, and unusual activity can get the app blocked ("Rate Limiting" in its [API docs](https://www.chess.com/news/view/published-data-api)).

## Reading what they answer

- **Only the games are essential.** When something else can't be fetched, such as ratings, a puzzle rating or a month of games, carry on: log `Continuing without …` and return `null` for it, and the panel shows "–". Two failures are different:
  - A rejected token (401) fails a Lichess lookup wherever it comes up, because the player has to connect again.
  - After a timeout or a 429 (`shouldStopAsking`), don't ask that site for anything else that the panel can do without. The next request would probably keep the player waiting too, and Lichess wants a minute's rest after a 429.
- **What arrived before an export stopped is only used for the accuracy.** An average says how many games it's from. The main export needs at least 40 games to be used (`ENOUGH_GAMES`), and fails with fewer: the panel would show them just as it does for someone who has never played more.
- **On Lichess, 40 games are enough once the player has waited 5 seconds** (`lichessSettleMs`), even if no other game comes. Lichess sends games one by one, evenly, and only 6 a second instead of 30 to public proxies, or 10 to VPNs (`throttle` in `GameApiV2.scala`, `defaultRateLimitStrategy` in `constants.scala`, in `lila`). At 6, the 40th comes after 6.7 seconds and the 64th after 10.5. In the week before 28 December 2026, 2.6% of lookups waited over 5 seconds for the games, and one waited 12.9, close to the export's limit of 15. The streak and the accuracy then take about 3 seconds more on such an address.
- **Chess.com's search starts with this month, without asking which months there are.** The list only comes when that isn't enough, which saves about 0.24 seconds for half of the lookups. This month was the newest for all 189 opponents tried (29 December 2026).
  - Its months begin at midnight in California: of 92 games that ended between that and midnight UTC, all were in the month by California's time.
  - A month without games is an empty list, not a 404. That can be an old answer too, so its age counts for the streak like any other month's. It isn't one of the three months before settling.
  - Write the name in lower case, as the list does. Chess.com redirects other spellings, and the month would be read twice.
- **Chess.com can't filter games**, except by time control: `games/live/{base}/{increment}` has every live game that the player ever had at one. It takes about 0.4 seconds, and 4 ms more for each game, and answers 404 for some players with thousands. It isn't used. In place of the older months, for the 65 of 189 opponents who needed those and had at most 500 rated games, it would have cut the wait for the slowest tenth from 3.9 to 1.9 seconds and found more games for 24, but a tenth of them would have had games from about three years ago.
- **The search through Chess.com's months settles for less than 64 games**, because each month is a request of its own and the player waits for all of them. One lookup in 20 read eight months or more, which typically took 4 to 5 seconds against 2 for one month, and the last months added little (December 2026):
  - 40 games are enough from the third month on (`ENOUGH_GAMES`). In 23 of those slow lookups, that and the next rule read 147 months instead of 210. 8 had fewer games, and none lost an insight. With 30, twice as many insights changed.
  - It stops once it has every rated game that `/stats` counts, and at least 10 of the colour (`FEWEST_GAMES`), which the panel needs for its insights. Without those 10, someone with only casual games had an empty panel whenever they weren't in the newest month. Casual games in older months are left out, so a streak that reaches the last month read is `null`.
  - Don't settle for 10 games after six months, to help players with few games: 3 of the 23 lost their opening insight and 2 their ending.
- Few games are analysed: about 14% on Chess.com and 9% on Lichess (December 2026). So the accuracy counts both colours: every game of that type in the months that the API reads anyway on Chess.com, and one more export on Lichess, of analysed games from the last six months. Lichess sends 30 games a second, so every game that it asks for keeps the player waiting:
  - **Both colours have to weigh in, however much the opponent analyses**: the user chose an average over both. So it always asks for at least five games, and for what's missing to make 15. When all of those are of one colour, it asks once more for five of the other, which about 1 player in 20 needs. The average is over 15 at most, so the latest ten of this colour and five of the other. Averaging all 39 of one player's with those five would be slightly closer to their overall accuracy (typically 1.3 points off against 2.0), but leave the other colour a ninth of the weight.
  - It asks for the other colour, because it has this one's latest. With fewer than five of this one it asks for both, so that the other doesn't outweigh it, and older games count as well.
  - In four runs of 75 analysed games, the average of 15 was typically 1.7 points from the average of all 75, against 2.6 with 10 games and 1.3 with 20 (December 2026).
  - It goes last and gets three seconds, because the panel can do without it.
- Let the games decide whether a player exists. The other endpoints also answer 404 for players who do.
- Chess.com leaves out `best` for some players, mostly those with under 10 games at that speed (68 of 525 ratings on 27 December 2026). Their peak is `null`, never an estimate, because the panel would show it as a fact. `best` is the best rating reached by a win, not always the highest, so the peak is also `null` when `best` is below the current rating (2 of those 525).
- **A streak counts the same games as the rest of the panel, but in both colours**: rated ones on Lichess, and all of them on Chess.com. Of 27 "Tilt" counted from one colour, only 7 were real. It's `null` when the newest games may be missing, never a guess, because the panel could call a player who has just won "Tilt".
- **On Chess.com the streak comes from the months that the API reads anyway**, and those can be old. Chess.com keeps an answer for about half an hour, so on a rematch both `/stats` and the month are usually from before the last game. With nothing but `/stats` to compare the month with, 33 of 57 streaks were wrong when ten streamers were looked up every four minutes for half an hour (27 December 2026):
  - `Last-Modified` is when Chess.com built the answer. The streak only counts when that was at most 10 seconds before `Date`: of 10,803 real games, 7 started that soon after the player's previous one. Don't trust `Age` or a `cf-cache-status` of `REVALIDATED` instead: a month that was checked again at 22:17 and 22:24 kept its old date, and lacked games that had ended at 22:03 and 22:22. Adding a query to the URL doesn't get a newer answer.
  - The rating in `/stats` can't show that an old month is whole: 16% of the streaks that it accepted would have been wrong, because a win and a loss often cancel out (189 opponents, 29 December 2026).
  - So players that others look up often have no streak either: 11 of 30 streamers had an old month at the first lookup. A new answer from `/stats` could have confirmed only one of those.
  - `last.date` in `/stats` shows when the list of months doesn't have the newest one yet. It also counts variants such as odds chess, so there's no streak just after one of those. In daily games it's the last move in any game, even one that's still on, so it isn't used for them: 6 of 6 daily players had no streak because of it.
- **On Lichess the streak has its own export**, because the panel is about rated games, and `resultStreak` in `/perf` counts casual games and those against the computer. A player who had won two rated games was shown as having lost two, both against Stockfish. `/perf` can't tell how many of its games were rated.
  - It asks for rated games only, since the latest game that ended differently, which the 64 games of one colour show. Leaving casual games out ourselves meant reading past them at 30 a second: opponents with hundreds of casual games since their last rated one took the full 3 seconds and got no streak, and an accuracy from fewer games or none, because nothing is asked for after a timeout (just under 1% of lookups in December 2026). One of them had lost his last 8.
  - Lichess answers from its search when an export has `rated`, `color` or `analysed`, or has `perfType` and the player has played another speed since `since` (`guessIfConfigRequiresElasticSearch` in `lila`). **The search gets games up to about five minutes late**, and everything else comes at once. So the streak only counts when `playStreak.lastDate` in `/perf`, the last move of their last game at that speed, casual ones included, is the newest game's.
  - Otherwise, one more export without filters asks for the latest 15 games since that one, which come at once. The streak counts when their last game is among them. With all 15 there may be more, as for someone who has moved on to casual games, so then their rating in `/perf` has to be what their newest rated game left them with, `rating` plus `ratingDiff`.
  - Don't go by the rating alone to save that export, even when their last move was a while ago: a win and a loss often cancel out, a draw can leave it as it was, and the last move can be long before the end of a game that ended on time.
  - Reading stops when the streak has ended, and `max` stops it at 30, which is the longest streak that the API gives.
  - The 64 games always come from the search, so they can be without the last few minutes.
  - Exports without the search are ordered by when games were created, so correspondence games, which overlap, have no streak.
  - It comes after the rating history: it reads the most, and nothing else is asked for after a timeout.
- Lichess only works out what's in `stat` of `/perf` when someone signed in opens a player's page for that speed, and until then answers 0 for all of it, `count.all` included. Our request doesn't count (`computeIfNeeded` in `lila`). All 40 arena players that we asked for had it (27 December 2026).
- A game counts for a player only when one side has their name. An archive can name them differently after they change it, and the game would otherwise count as one with black.
- Leave out games that nobody really played: they were counted as draws, wins and losses, and ended streaks. Chess.com keeps `aborted` ones, rated ones included. On Lichess, whoever turns up wins: with `noStart` in an arena, but `outoftime` in a Swiss, so count the moves rather than reading the status (`didBothMove`).
- A Lichess player who goes berserk gets no increment, while `clock` still names the usual one. With it added, their moves in 2+1 looked a second slower than they were. Only `[WhiteBerserk "true"]` or `[BlackBerserk "true"]` in the PGN says so, which is why the export has `pgnInJson`: it's nearly three times the size, and takes the same 3 seconds (28 December 2026). The documented `berserk` field only comes with a tournament's own export. Don't go by the clock: in a Swiss it runs before the first move, so a late player looks berserk, and at 1+2 going berserk takes no time off.
- Lichess's `clocks` has one more than there are moves, unless the game ended on the board: the clock when it ended.
- Lichess's highest rating can also be below the current one, when that is provisional. It's `null` then, as on Chess.com.
- Lichess gives players a default rating, usually 1500, at speeds they've never played. Check the number of games before counting it as a rating.
- When parsing data from the sites, such as opening names, try it on a few thousand real games from the public API as well as the recorded ones. The `try-on-real-games` skill gets them, 50 or so for each player.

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
- The jobs in CI share one token and run in parallel, so they can make each other slow. Compare timings across runs before blaming a change. A runner can also have an address that Lichess slows, and then every lookup in that run takes about 10 seconds.
- Locally, a password manager's CLI waits for the user to approve reading the token and gives up after about a minute, so warn them before running it.
- A new test player has to be added to `TEST_PLAYERS` in `src/handlers/lookup-metrics.js` and to the queries in the `check-production` skill, or the tests count as real lookups.
