# Chess.com/Lichess Opponent Insights API

The backend of the [Chrome extension](../extensions/chrome). Give it a player, a game speed and a colour, and it looks up their last 64 games on Chess.com or Lichess and returns how they play.

```bash
curl -G https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod/user-analytics \
  -d platform=chesscom -d username=hikaru -d gameType=blitz -d colour=white
```

```json
{
  "performance": {
    "currentRating": 3430,
    "highestRating": 3515,
    "highestRatingDateTime": "2026-12-12T16:48:59.000Z",
    "totalNumberOfGames": 64,
    "totalNumberOfDisconnects": 0,
    "currentWinningStreak": 0,
    "currentLosingStreak": 1,
    "tilt": false
  },
  "games": {
    "stats": {
      "numberOfGames": 64,
      "win": { "mateRate": 0.14, "resignRate": 0.79, "outOfTimeRate": 0.07 },
      "lose": { "mateRate": 0.17, "resignRate": 0.67, "outOfTimeRate": 0.17 }
    },
    "results": ["lose", "draw", "win"],
    "accuracy": { "average": 85.2, "numberOfGames": 41 },
    "openings": [
      {
        "name": "Nimzowitsch Larsen Attack Classical Variation 2.Bb2 Nf6",
        "insights": {
          "numberOfGames": 4,
          "totals": { "win": 4, "lose": 0, "draw": 0 },
          "results": { "win": { "resigned": 4 }, "lose": {}, "draw": {} }
        },
        "variations": []
      }
    ],
    "moveTimes": [
      [
        [179.9, 1.4],
        [178.5, 0.3],
        [178.2, 2.8]
      ]
    ]
  },
  "latestPuzzleRating": { "date": "2026-12-08T14:17:09.000Z", "value": 2746 }
}
```

That's a real response, rounded and cut short: `results` and `moveTimes` have an entry for each game, and `openings` has every opening they played.

## Reference

`GET /user-analytics`

| Parameter  | Value                                                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `platform` | `chesscom` or `lichess`                                                                                                                 |
| `username` | The player to look up                                                                                                                   |
| `gameType` | Chess.com: `bullet`, `blitz`, `rapid` or `daily`<br>Lichess: `ultraBullet`, `bullet`, `blitz`, `rapid`, `classical` or `correspondence` |
| `colour`   | `white` or `black`, the colour the player has                                                                                           |

Lichess only shares a player's games with signed-in users, so Lichess requests also need a Lichess access token, as `Authorization: Bearer <token>`. The API passes it on to Lichess.

### Response

| Field                                                          | Meaning                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `performance.currentRating`, `.highestRating`, `.lowestRating` | Their ratings at this speed, and when they reached the highest and lowest. Chess.com has no lowest rating, so that one is an estimate without a date. `.highestRating` is `null` when the site gives none, or one below the current rating, or when Chess.com's is 100 or more above the current rating and from before it knew the player's level.                |
| `performance.totalNumberOfDisconnects`, `.totalNumberOfGames`  | How many games they abandoned, and out of how many: all their games at this speed on Lichess, or the games looked up on Chess.com.                                                                                                                                                                                                                                 |
| `performance.currentWinningStreak`, `.currentLosingStreak`     | How many games in a row they've just won or lost at this speed, in both colours. On Lichess, only rated games count, so none against the computer. A draw ends either streak.                                                                                                                                                                                      |
| `performance.tilt`                                             | Whether they've lost three or more in a row, without a break of an hour, from the end of one of the last three to the end of the next, or since.                                                                                                                                                                                                                   |
| `games.stats.win`, `.lose`                                     | The fractions of their wins and losses that ended by checkmate, resignation and time. They're `null` when there are no wins, or no losses.                                                                                                                                                                                                                         |
| `games.results`                                                | `win`, `draw` or `lose` for each game, newest first.                                                                                                                                                                                                                                                                                                               |
| `games.accuracy`                                               | The `average` accuracy of their analysed games at this speed, in both colours, and the `numberOfGames` it comes from, or `null` if none were analysed. On Chess.com, those are the reviewed games in the months that were read. On Lichess, they're the latest, 15 at most, and both colours are in it if they have analysed games of both in the last six months. |
| `games.openings`                                               | Their openings, most played first, with the result and the site's own name for how each game ended. On Lichess, each opening also has its `variations`, and an `accuracy` if any of its games were analysed.                                                                                                                                                       |
| `games.moveTimes`                                              | One list for each game, with `[seconds left, seconds taken]` for each of their moves. The increment is added back, except on Lichess for a player who went berserk, because they get none.                                                                                                                                                                         |
| `latestPuzzleRating`                                           | Their puzzle rating and its date, or `null` if they don't have one or it can't be fetched. On Chess.com it's their best, because Chess.com only gives their best and their lowest.                                                                                                                                                                                 |

Any rating is `null` if the site doesn't have it or if the ratings can't be fetched. Lichess hides the ratings of players it has marked for breaking its rules, so theirs are `null` too, both counts next to them are 0, and both streaks are `null`.

Chess.com only gives games a month at a time, so the API reads back through the player's 12 most recent months with games until it has 64. From the third month on, 40 are enough, and it stops sooner once it has as many rated games as Chess.com counts for the player at this speed, and at least 10 of the colour. If some months can't be fetched, it uses the games it found, and the request only fails if none can.

On Lichess, one request gets all 64. If they come slowly, 40 are enough once 5 seconds have passed, or if the connection is lost.

Both streaks are `null` when the newest games may be missing, or when the streak could be longer than the games show:

- **On Chess.com:** when it built its answer for the newest month over 10 seconds earlier, when its ratings show a later game than its months do, or when the streak reaches a month that can't be fetched, or one that wasn't read because there were enough games. It keeps an answer for half an hour or longer, so there's usually no streak for a player who was looked up shortly before, by anyone.
- **On Lichess:** when the games since the streak began can't be fetched, or don't have the player's last game yet, or when the streak hasn't ended within 30 games at this speed, casual ones included. Correspondence games have no streak, because players have several of those on at once.

The browser can reuse a successful answer for 30 seconds from when it asked (`Cache-Control: private, max-age=30`), so a quick reload, or another tab with the same game, doesn't look the player up again. It never keeps the API's own errors (`no-store`).

### Errors

Errors have a body of `{ "message": "..." }`.

| Status | Meaning                                                       |
| ------ | ------------------------------------------------------------- |
| `400`  | A parameter is missing or invalid                             |
| `401`  | A Lichess request has no access token, or Lichess rejected it |
| `404`  | The player doesn't exist                                      |
| `429`  | Chess.com or Lichess is limiting requests                     |
| `502`  | Chess.com or Lichess failed in another way                    |
| `504`  | Chess.com or Lichess took too long                            |

## How it's built

One AWS Lambda function (Node.js 26) behind API Gateway, deployed with [osls](https://github.com/oss-serverless/serverless), a maintained fork of Serverless Framework v3.

| Folder                                                                           | What's in it                                                                                                                           |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/handlers`](src/handlers)                                                   | The endpoint: checks the request and turns failures into errors                                                                        |
| [`src/core`](src/core)                                                           | What both sites share, such as `analyse-games.js`, which turns their games into analytics                                              |
| [`src/core/chesscom`](src/core/chesscom), [`src/core/lichess`](src/core/lichess) | A folder for each site. `fetch-*.js` modules call the site's API, and pure `parse-*.js` modules turn the responses into the same shape |

## Development

You need Node 26 (see [`.nvmrc`](../.nvmrc)). Install the dependencies with `npm ci`, then format and lint with:

```bash
npm run format
npm run lint
```

### Testing

There are two suites:

| Suite | Command             | Needs   | What it tests                                                            |
| ----- | ------------------- | ------- | ------------------------------------------------------------------------ |
| unit  | `npm test`          | nothing | All logic and the handlers, against recorded Chess.com/Lichess responses |
| live  | `npm run test:live` | network | The real Chess.com and Lichess APIs, and optionally the deployed API     |

The unit suite is deterministic: any network request that isn't mocked fails.

The live suite checks properties that hold for any player (rates between 0 and 1, totals add up, and so on) rather than exact values, so it keeps passing as players play more games. The unit tests check the same properties (`tests/support/expect-valid-analytics.js`), because pull requests don't run the live suite. Some of the live suite needs environment variables, and is skipped without them:

- `LICHESS_PAT`: a [Lichess personal access token](https://lichess.org/account/oauth/token) (no scopes needed). Lichess only allows exporting a player's games with authentication, so the Lichess analytics tests need it.
- `API_URL`: the deployed API, e.g. `https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod`, to smoke test a deployment.

```bash
LICHESS_PAT=... API_URL=... npm run test:live
```

### Recorded responses

The unit tests use real responses recorded into `tests/fixtures` by:

```bash
LICHESS_PAT=... npm run record-fixtures            # or: npm run record-fixtures -- chesscom|lichess
```

Several unit tests have hand-checked expectations against these recordings (e.g. how many of the recorded games were won by mate), so re-recording means updating those tests. Without `LICHESS_PAT`, `lichess/user-games.ndjson` isn't recorded.

## Deploying

Merging a change to the API into `main` deploys it. See [DEPLOYING.md](DEPLOYING.md) for how that works, deploying by hand, and setting up AWS from scratch.

## Monitoring

The [dashboard](https://eu-west-2.console.aws.amazon.com/cloudwatch/home?region=eu-west-2#dashboards/dashboard/chess-analytics-prod) shows how many lookups worked and failed, and how long they took. It needs a sign-in to the AWS account. `dashboard.js` draws it and `serverless.yml` deploys it with the API, so change it there: edits in the console are lost on the next deploy.

Its numbers are metrics that the API writes to its log in CloudWatch's [embedded metric format](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format.html). They're kept for 15 months, name nobody and leave out our own live tests:

| Metric                                    |                                                                                                                                                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ChesscomLookupTime`, `LichessLookupTime` | How long each lookup that worked took. Their sample count is the number of lookups                                                                                                                         |
| `ChesscomFailures`, `LichessFailures`     | 1 for a lookup that ended in any other error, such as a timeout or a rate limit, and 0 for one that worked, so the average is the share that failed                                                        |
| `RejectedLookups`                         | Lookups that ended in 400 or 404: not a player, or a game type that the API doesn't support                                                                                                                |
| `Visitors`                                | Visits to the website, once a day for each browser: 1 for a new visitor, 0 for one who came back. The sample count is the number of visits                                                                 |
| `CardsWithStockfish`                      | Visits to the website from the extension's card: 1 when Stockfish had read the game, 0 when the card only had facts. The sample count is the number of visits, and the average is the share with Stockfish |
| `AnalysisTime`                            | How long the website took to analyse a game                                                                                                                                                                |
| `WebsiteErrors`                           | Errors in the website's own code, without failed downloads. One is enough to send [an email](DEPLOYING.md#alarms)                                                                                          |
| `UsefulExplanations`                      | Answers to "Was this useful?": 1 for yes, 0 for no. The average is the share of yes                                                                                                                        |

The last five come from the website, which posts to `/report` ([`receive-report.js`](../site/server/receive-report.js)). Each answer to "Was this useful?" is also logged for a year, with its reasons, note, move and position, and without a name.

A Lichess lookup with a missing or refused access token (401) isn't counted. Before adding a metric, read [what it costs](DEPLOYING.md#what-it-costs).

For anything the metrics don't show, use the logs, which are kept for 14 days. Each request logs its parameters (`Request received: {...}`), then the status it responded with and how long it took (`Responded 200 in 2345 ms`). To see how requests are doing, run this in [CloudWatch Logs Insights](https://eu-west-2.console.aws.amazon.com/cloudwatch/home?region=eu-west-2#logsV2:logs-insights) on `/aws/lambda/chess-analytics-prod-fetchUserAnalytics`:

```
filter @message like "Request received" or @message like "Responded "
| parse @message /"platform":"(?<platform>[^"]*)"/
| parse @message /"gameType":"(?<gameType>[^"]*)"/
| parse @message /Responded (?<status>\S+) in (?<ms>\d+) ms/
| stats latest(platform) as p, latest(gameType) as g, latest(status) as s, latest(ms) as d by @requestId
| stats count() as requests, pct(d, 50) as medianMs, pct(d, 95) as p95Ms by p, g, s
| sort p, g, s
```

Each request to Chess.com or Lichess logs how long it took to answer (`chesscom https://api.chess.com/pub/player/<name>/stats answered 200 in 234 ms`) or to time out (`... timed out after 10003 ms`). The time stops when the answer starts to arrive, before its body is read.

Each successful request also logs the player's rating in bands of 200 (`Opponent rating: 1200-1399`), or `unrated` when the site gives no rating or the player has no games. Both sites mostly pair players with similar ratings, so this roughly shows the level of the people using the extension.

A `504` means Chess.com or Lichess took too long, `502` that it failed, and `400` that the request was invalid, e.g.
a game type the API doesn't support. `error` means the handler threw (see the logs for that request).
