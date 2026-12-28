---
paths:
  - "**/serverless.yml"
  - "**/DEPLOYING.md"
  - "api/github-deploy.yml"
  - "api/dashboard.js"
  - "api/src/**/*metrics.js"
  - "site/certificate.yml"
  - "site/server/**"
---

# AWS

The API and the website have a `serverless.yml` and a stack each, so either can be deployed without the other. Merging deploys them. Setting AWS up from scratch, and the prices and allowances, are in `api/DEPLOYING.md`, and how the website is hosted is in `site/DEPLOYING.md`.

## What deploys may do

`api/github-deploy.yml` holds the deploy role for GitHub Actions and the `chess-analytics-boundary` permissions boundary. CI doesn't deploy it. The user does, by hand, so a change to it has to be deployed before the pull request that needs it merges.

- The deploy role can only touch resources named `chess-analytics-prod-*` or `chess-analytics-site-prod-*`, apart from API Gateway and a few CloudFront types, which can't be limited by name (`site/DEPLOYING.md`).
- Every IAM role or user in a `serverless.yml` needs `chess-analytics-boundary` as its permissions boundary, and can do no more than the boundary allows.
- A new AWS service, or more access for the Lambda functions or the checks user, needs both changed first.
- Build ARNs from `${AWS::AccountId}` and the other pseudo parameters: the account ID must not be in the repo.

## Before merging

Removing a resource from a `serverless.yml` deletes it on the next deploy, data included. To see what a change will do, package it on `main` and on your branch, and compare the `Resources` in `cloudformation-template-update-stack.json`. Packaging works offline with dummy credentials: `env -u AWS_PROFILE AWS_ACCESS_KEY_ID=x AWS_SECRET_ACCESS_KEY=x npx serverless package --stage prod --package <dir>`.

## Costs, metrics and logs

- The user wants everything in AWS to stay in the free tier. Check the current prices before adding any AWS service, and tell the user what it costs. CloudWatch gives 10 metrics of our own, 3 dashboards and 5 GB of logs a month, and the website has to stay within CloudFront's free allowance.
- All 10 metrics are taken (`METRICS` in `api/src/core/metrics.js`), and a test fails at the eleventh. They never have dimensions, because each combination of values is billed as another metric. Anything with many values, such as usernames or versions, belongs in the logs.
- Metrics must not name players, and what the API keeps has to match `PRIVACY.md`.
- `api/dashboard.js` draws the dashboard, and a deploy replaces what was changed in the console. Links to it in the docs are fine, because they need a sign-in and have no account ID. Never share it publicly, and never paste a console address that starts with the account ID.
- In a Logs Insights query, never name a column after the field it's worked out from. `latest(build) as build` fails with "Cycle found in operation dependency graph", and `sum(times) as times` leaves the column out without an error. Deploying the dashboard doesn't run its queries, so try a new one with `insights.sh` from the `check-production` skill first.
- The website's bucket name, which the deploy job masks, never appears in a log.
- `fetchUserAnalytics` has 512 MB for the CPU that comes with it, not for the memory: in a test, lookups took a quarter of the time they took with 128 MB. Low memory use is no reason to lower it.
- Alarms email the user when a site's lookups or the website's visits stop for 24 hours, when at least half of a site's lookups fail for 3 hours, and when the website's own code fails once (`github-deploy.yml`, explained in `api/DEPLOYING.md`). They read `ChesscomLookupTime`, `LichessLookupTime`, `Visitors`, `ChesscomFailures`, `LichessFailures` and `WebsiteErrors`, so a change that stops recording one of those, such as fetching a site's games in the browser, takes its alarm away too. They matter: before them, the Chess.com panel could disappear without anyone noticing, and most of the store's bad reviews are about that.
