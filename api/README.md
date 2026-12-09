# Chess.com/Lichess Opponent Insights API

AWS Lambda functions (Node.js 26) behind API Gateway, deployed with [osls](https://github.com/oss-serverless/serverless) (a maintained fork of Serverless Framework v3):

- `GET /user-analytics`: analytics for a player's recent games on Lichess or Chess.com. See the [contract](src/handlers/NOTES.adoc).
- `GET /opponent-notes` and `POST /opponent-notes`: a user's notes on an opponent, stored in DynamoDB.

Code for each platform is in `src/core/{chesscom,lichess}`: `fetch-*.js` modules call the platform's API and pure `parse-*.js` modules turn the responses into analytics.

## Testing

There are three suites:

| Suite       | Command                    | Needs   | What it tests                                                                    |
| ----------- | -------------------------- | ------- | -------------------------------------------------------------------------------- |
| unit        | `npm run test:unit`        | nothing | All logic and the handlers, against recorded Chess.com/Lichess responses         |
| integration | `npm run test:integration` | Docker  | The opponent notes handlers against DynamoDB Local (started with Testcontainers) |
| live        | `npm run test:live`        | network | The real Chess.com and Lichess APIs, and optionally the deployed API             |

`npm test` runs the unit and integration suites. They're deterministic: any network request that isn't mocked fails.

The live suite checks properties that hold for any player (rates between 0 and 1, totals add up, and so on) rather than exact values, so it keeps passing as players play more games. Some of it needs environment variables, and is skipped without them:

- `LICHESS_PAT`: a [Lichess personal access token](https://lichess.org/account/oauth/token) (no scopes needed). Lichess only allows exporting a player's games with authentication, so the Lichess analytics tests need it.
- `API_URL`: the deployed API, e.g. `https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod`, to smoke test a deployment. This writes to the opponent notes table, always to the same item (`ci-smoke-test`).

```bash
LICHESS_PAT=... API_URL=... npm run test:live
```

### Fixtures

The unit tests use real responses recorded into `tests/fixtures` by:

```bash
LICHESS_PAT=... npm run record-fixtures            # or: npm run record-fixtures -- chesscom|lichess
```

Several unit tests have hand-checked expectations against these recordings (e.g. how many of the recorded games were won by mate), so re-recording means updating those tests. Without `LICHESS_PAT`, `lichess/user-games.ndjson` isn't recorded.

## Deploying

Merging to `main` deploys with GitHub Actions. To deploy manually, with AWS credentials for the account:

```bash
npm run deploy
```

## Monitoring

Each request logs its parameters (`Request received: {...}`), then the status it responded with and how long it took (`Responded 200 in 2345 ms`). To see how requests are doing, run this in [CloudWatch Logs Insights](https://eu-west-2.console.aws.amazon.com/cloudwatch/home?region=eu-west-2#logsV2:logs-insights) on `/aws/lambda/chess-analytics-prod-fetchUserAnalytics`:

```
filter @message like "Request received" or @message like "Responded "
| parse @message /"platform":"(?<platform>[^"]*)"/
| parse @message /"gameType":"(?<gameType>[^"]*)"/
| parse @message /Responded (?<status>\S+) in (?<ms>\d+) ms/
| stats latest(platform) as p, latest(gameType) as g, latest(status) as s, latest(ms) as d by @requestId
| stats count() as requests, pct(d, 50) as medianMs, pct(d, 95) as p95Ms by p, g, s
| sort p, g, s
```

A `504` means Chess.com or Lichess took too long, `502` that it failed, and `400` that the request was invalid, e.g.
a game type the API doesn't support. `error` means the handler threw (see the logs for that request).

## Formatting and linting

```bash
npm run format
npm run lint
```
