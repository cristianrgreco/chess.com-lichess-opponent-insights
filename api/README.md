# Chess.com/Lichess Opponent Insights API

An AWS Lambda function (Node.js 26) behind API Gateway, deployed with [osls](https://github.com/oss-serverless/serverless) (a maintained fork of Serverless Framework v3):

- `GET /user-analytics`: analytics for a player's recent games on Lichess or Chess.com. See the [contract](src/handlers/NOTES.adoc).

Code for each platform is in `src/core/{chesscom,lichess}`: `fetch-*.js` modules call the platform's API and pure `parse-*.js` modules turn the responses into analytics.

## Testing

There are two suites:

| Suite | Command             | Needs   | What it tests                                                            |
| ----- | ------------------- | ------- | ------------------------------------------------------------------------ |
| unit  | `npm test`          | nothing | All logic and the handlers, against recorded Chess.com/Lichess responses |
| live  | `npm run test:live` | network | The real Chess.com and Lichess APIs, and optionally the deployed API     |

The unit suite is deterministic: any network request that isn't mocked fails.

The live suite checks properties that hold for any player (rates between 0 and 1, totals add up, and so on) rather than exact values, so it keeps passing as players play more games. Some of it needs environment variables, and is skipped without them:

- `LICHESS_PAT`: a [Lichess personal access token](https://lichess.org/account/oauth/token) (no scopes needed). Lichess only allows exporting a player's games with authentication, so the Lichess analytics tests need it.
- `API_URL`: the deployed API, e.g. `https://rlabb3msg0.execute-api.eu-west-2.amazonaws.com/prod`, to smoke test a deployment.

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

Merging a change to the API into `main` deploys it with GitHub Actions. The paths that count are in `on.push.paths` in `.github/workflows/api.yml`. The deploy job signs in to AWS as the `chess-analytics-github-deploy` role through GitHub's OIDC, so the repo holds no AWS keys. To deploy manually, with admin credentials for the account:

```bash
npm run deploy
```

### Setting up AWS from scratch

The API lives in two CloudFormation stacks in `eu-west-2`:

- `chess-analytics-github-deploy`, from `github-deploy.yml`: GitHub's OIDC provider, the deploy role and the `chess-analytics-boundary` permissions boundary. It's deployed by hand, never by CI, so that a deploy can't widen its own permissions.
- `chess-analytics-prod`, from `serverless.yml`: the API, and the read-only `chess-analytics-prod-checks` user for the `check-production` skill. CI deploys it.

With admin credentials for the account, in `api/`:

1. Deploy the first stack. It has to exist before the second, because `serverless.yml` gives the Lambda role and the checks user its boundary.

   ```bash
   aws cloudformation deploy --region eu-west-2 --stack-name chess-analytics-github-deploy --template-file github-deploy.yml --capabilities CAPABILITY_NAMED_IAM
   ```

2. Give the deploy job the role. The role trusts any job in the repo's `aws` environment, so first create the environment if it's missing, and let only `main` use it:

   ```bash
   gh api -X PUT "repos/{owner}/{repo}/environments/aws" -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
   gh api -X POST "repos/{owner}/{repo}/environments/aws/deployment-branch-policies" -f name=main -f type=branch
   ```

   Then put the role in the environment's secret:

   ```bash
   aws cloudformation describe-stacks --region eu-west-2 --stack-name chess-analytics-github-deploy --query "Stacks[0].Outputs[?OutputKey=='deployRoleArn'].OutputValue" --output text | gh secret set AWS_DEPLOY_ROLE_ARN --env aws
   ```

3. Deploy the API with `gh workflow run api.yml --ref main`.
4. Create the checks user's access key, and keep it in a password manager. CloudFormation doesn't create it, because the secret would show in the stack.

   ```bash
   aws iam create-access-key --user-name chess-analytics-prod-checks
   ```

To change what deploys may do, edit `github-deploy.yml`, then deploy it with step 1 before merging the pull request that needs it.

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

Each request to Chess.com or Lichess logs how long it took to answer (`chesscom https://api.chess.com/pub/player/<name>/stats answered 200 in 234 ms`) or to time out (`... timed out after 10003 ms`). The time stops when the answer starts to arrive, before its body is read.

A `504` means Chess.com or Lichess took too long, `502` that it failed, and `400` that the request was invalid, e.g.
a game type the API doesn't support. `error` means the handler threw (see the logs for that request).

## Formatting and linting

```bash
npm run format
npm run lint
```
