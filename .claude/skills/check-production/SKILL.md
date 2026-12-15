---
name: check-production
description: Check how the deployed API is doing since a release or deploy, from CI's live runs, CloudWatch metrics and the Lambda logs. Use after merging to main, after publishing a release, or when asked how things are looking in production.
---

# Check production

What you find stays in the conversation. The logs hold players' usernames and the repo is public, so never put usernames, request counts or other usage figures in the repo, a pull request or an issue.

## What changed, and when

1. Releases: `gh release list --limit 5`. A draft isn't out yet, and a published one reaches users only after the store review. Note when the latest was published.
2. API deploys: every merge to `main` that touches `api/` deploys, then runs the live tests as a smoke test. List them with `gh run list --workflow api.yml --branch main --limit 10`, and check the stack's last update with `aws cloudformation describe-stacks --region eu-west-2 --stack-name chess-analytics-prod --query 'Stacks[0].LastUpdatedTime'`.
3. When a change might matter, compare the windows between deploys, not whole days.

## CI

- Look at the nightly and manual runs (`gh run list --workflow live.yml --limit 10`) and the smoke tests in the deploy runs. For a failure, `gh run view <id> --log-failed`.
- A manual live run tests its own branch against the deployed API, so it fails when the branch expects something that isn't deployed yet. Check the run's `headBranch` before blaming production.
- The timing tests print each site's median times. Compare them across runs with `gh run view <id> --log | grep '| Median |'`.

## AWS

The AWS CLI needs credentials for the account with the stack in `eu-west-2`. If none work, ask the user. Don't go looking for credentials.

- Functions: `chess-analytics-prod-fetchUserAnalytics`, `-getOpponentNotes` and `-createOrUpdateOpponentNotes`.
- API Gateway: `prod-chess-analytics`.
- Logs: `/aws/lambda/chess-analytics-prod-*`, kept for 14 days. Metrics go back further.

The scripts in this folder need `aws`, `jq` and `node`:

- `metrics.sh <start> [end]` prints one row per day: the analytics function's calls, errors, throttles and duration, calls to the notes functions, and API Gateway's requests, 4XX, 5XX and p95 latency. Times are ISO 8601, such as `2026-12-09T20:30:00Z`.
- `insights.sh <start> <end|now> <query>` runs a Logs Insights query on the analytics function's logs and prints the rows tab-separated.

## Logs Insights queries

Each request logs `Request received: {...}` with its parameters and `Responded <status> in <ms> ms`. Upstream problems log `<platform> <url> timed out` or `responded with <status>: <body>`, and unexpected errors log `ERROR` with a stack trace.

Responses by day and status:

```
filter @message like /Responded/
| parse @message "Responded * in * ms" as status, ms
| stats count(*) as n, pct(ms, 50) as p50, pct(ms, 95) as p95 by bin(1d) as day, status
| sort day, status
```

Response times by site, with test players apart:

```
filter @message like /Request received|Responded/
| parse @message /"platform":"(?<platform>[a-z]+)"/
| parse @message /"username":"(?<player>[^"]+)"/
| parse @message /Responded (?<status>\d+) in (?<ms>\d+) ms/
| stats earliest(platform) as site, earliest(player) as who, max(ms) as duration, max(status) as code by @requestId
| filter code = 200
| stats count(*) as n, pct(duration, 50) as p50, pct(duration, 90) as p90 by site, who =~ /(?i)^(thibault|DrNykterstein|penguingim1|ci-smoke-test|Hikaru)$/ as test
| sort site, test
```

Upstream problems:

```
filter @message like /timed out|responded with|Continuing without|ERROR/
| parse @message /(?<kind>timed out|responded with \d+|Continuing without|ERROR)/
| stats count(*) as n by kind
| sort n desc
```

Lichess times by Lambda container, oldest first:

```
filter @message like /Request received|Responded/
| parse @message /"platform":"(?<platform>[a-z]+)"/
| parse @message /Responded (?<status>\d+) in (?<ms>\d+) ms/
| stats earliest(@timestamp) as t, earliest(platform) as site, max(ms) as duration, max(status) as code by @requestId, @logStream
| filter site = "lichess"
| sort @logStream, t
```

Everything one request logged: `filter @requestId = "<id>" | sort @timestamp asc`.

## Reading the numbers

- The live tests use `thibault`, `DrNykterstein`, `penguingim1` and `ci-smoke-test` on Lichess and `Hikaru` on Chess.com, in bursts. Keep the queries' list in step with `api/tests/live` and `extensions/chrome/tests/e2e`.
- The tests cause most 4XXs: `colour=red` gives 400 and Lichess without a token gives 401. Real players mostly get 404, for usernames Chess.com doesn't know.
- Lambda's `Errors` count only crashes. The handler turns upstream failures into 502 and 504 responses, which show as API Gateway 5XXs and in the logs.
- A 504 after 25 s is the request deadline. On Lichess, one after 15 s is the game export timeout. Both are in `timeouts` in `api/src/core/upstream.js`. A timeout that strikes while games are still arriving logs only the 504, not `timed out`.
- CI's live jobs share one Lichess token, which allows one game export at a time, so they can slow each other. Real players each use their own token.
- Lichess slows game exports from IP addresses that its proxy database lists as VPNs or proxies, to between a third and a fifth of the usual 30 games a second (`IpTrust.throttle` in `lichess-org/lila`). Now and then a Lambda container gets such an address and keeps it for as long as it lives. Every Lichess request it handles then takes about 11 s or times out, while its Chess.com requests stay fast, and CI's timing test fails when it lands there. When Lichess times look split in two, run the query by container.
- Extensions older than 1.7.0 still call the opponent notes endpoints. Once those calls stop, remove the endpoints, and their columns in `metrics.sh`.
- The usage plan in `serverless.yml` limits nothing, because no method requires an API key.

## Report

Say what's released and deployed, how CI is doing, then the errors and slow responses since, each with its evidence: when, which request IDs, and whether real players or only tests were affected.
