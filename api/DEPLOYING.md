# Deploying

Merging a change to the API into `main` deploys it with GitHub Actions, then runs the live tests against the deployed API. The paths that count as a change are in `on.push.paths` in [`api.yml`](../.github/workflows/api.yml).

The deploy job signs in to AWS as the `chess-analytics-github-deploy` role through GitHub's OIDC, so the repo holds no AWS keys.

To deploy by hand, with admin credentials for the account:

```bash
npm run deploy
```

## Setting up AWS from scratch

The API lives in two CloudFormation stacks in `eu-west-2`. The website has [its own](../site/DEPLOYING.md), and shares the first:

- `chess-analytics-github-deploy`, from `github-deploy.yml`: GitHub's OIDC provider, the deploy role that both the API and the website use, the `chess-analytics-boundary` permissions boundary, and the emails about spending and about a site that stops working. It's deployed by hand, never by CI, so that a deploy can't widen its own permissions.
- `chess-analytics-prod`, from `serverless.yml`: the API, and the read-only `chess-analytics-prod-checks` user for the `check-production` skill. CI deploys it.

With admin credentials for the account, in `api/`:

1. Deploy the first stack. It has to exist before the second, because `serverless.yml` gives the Lambda role and the checks user its boundary.

   ```bash
   aws cloudformation deploy --region eu-west-2 --stack-name chess-analytics-github-deploy --template-file github-deploy.yml --capabilities CAPABILITY_NAMED_IAM --parameter-overrides budgetEmail=<your address>
   ```

   AWS emails that address a link. Click it, because no alarm can reach you until you do. Without `budgetEmail`, the stack has no [alarms](#alarms) and no spending email. The address stays in AWS and never goes in the repo.

   Five of the six alarms then send their first email, and "OK" means that it's working. On a new account, the three "quiet" ones go off instead, because nobody has used anything yet. Each sends its "OK" after the first lookup on its site, or the first visit to the website.

   `chess-analytics-website-failing` only writes when something breaks. To see that it can, set it off by hand. The email arrives within a minute, and the alarm goes back to "OK" by itself, without another email. If it's already on, nothing comes:

   ```bash
   aws cloudwatch set-alarm-state --region eu-west-2 --alarm-name chess-analytics-website-failing --state-value ALARM --state-reason "Trying the email"
   ```

2. Give the deploy jobs the role. The role trusts any job in the repo's `api` environment, which deploys the API, and its `website` environment, which deploys the website, so each shows apart under the repo's deployments. First create the environments if they're missing, and let only `main` use them:

   ```bash
   for environment in api website; do
     gh api -X PUT "repos/{owner}/{repo}/environments/$environment" -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
     gh api -X POST "repos/{owner}/{repo}/environments/$environment/deployment-branch-policies" -f name=main -f type=branch
   done
   ```

   Then put the role in each environment's secret:

   ```bash
   for environment in api website; do
     aws cloudformation describe-stacks --region eu-west-2 --stack-name chess-analytics-github-deploy --query "Stacks[0].Outputs[?OutputKey=='deployRoleArn'].OutputValue" --output text | gh secret set AWS_DEPLOY_ROLE_ARN --env $environment
   done
   ```

3. Deploy the API with `gh workflow run api.yml --ref main`.
4. Create the checks user's access key, and keep it in a password manager. CloudFormation doesn't create it, because the secret would show in the stack.

   ```bash
   aws iam create-access-key --user-name chess-analytics-prod-checks
   ```

## Changing what deploys may do, or the alarms

Edit `github-deploy.yml`, then deploy it by hand, in `api/`, before merging the pull request that needs it. The stack keeps the address it already has:

```bash
aws cloudformation deploy --region eu-west-2 --stack-name chess-analytics-github-deploy --template-file github-deploy.yml --capabilities CAPABILITY_NAMED_IAM
```

## What it costs

These are the allowances that never run out, from AWS's pricing pages on 21 December 2026, and its price list on 22 December for alarms and SNS:

|                       | Free every month                                                    | What we use                                                      |
| --------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------- |
| CloudWatch metrics    | 10 of our own. AWS's metrics for Lambda and API Gateway don't count | All 10, listed in `src/core/metrics.js`                          |
| CloudWatch dashboards | 3, with up to 50 metrics each                                       | 1, in `dashboard.js`                                             |
| CloudWatch logs       | 5 GB                                                                | Far less. Kept for 14 days, and a year for `receiveReport`       |
| Lambda                | 1 million requests and 400,000 GB-seconds                           | 512 MB for each lookup, so 400,000 lookups of 2 seconds          |
| CloudFront            | 10 million requests and 1 TB                                        | A few files and a report every 15 seconds of use                 |
| CloudFront functions  | 2 million runs                                                      | One for each file, so about 100,000 visits. Then $0.10 a million |
| Budget emails         | All                                                                 | 1 budget                                                         |
| CloudWatch alarms     | 10                                                                  | 6, in `github-deploy.yml`                                        |
| SNS emails            | 1,000                                                               | One when an alarm goes off, and one when it clears               |

The website's address isn't free: about $16 a year for the domain, and $0.50 a month for its hosted zone.

**API Gateway is the exception.** Its free million requests a month end 12 months after the account was opened. After that it's about $3.50 a million, so 10,000 lookups cost about 4 cents.

To stay free:

- **Give our metrics no dimensions.** Each new combination of values is billed as another metric, at $0.30 a month. A username, a game type or a version would make thousands. Put those in the logs, which can be counted with Logs Insights.
- Add a metric only to `METRICS`. A test fails at the eleventh, and `recordMetrics` refuses any name that isn't there. The 10 are for the whole AWS account, so count other projects' too.
- Don't turn on API Gateway's detailed metrics, or alarms on more than 10 metrics.
- `receiveReport` takes requests from anyone who finds it. If someone floods it, stop it the same way as the API below, with `--function-name chess-analytics-site-prod-receiveReport`.
- Never share the dashboard publicly. It shows usage, and anyone with a public link could see it.

Nothing limits how many requests the API takes, and AWS can't cap spending, so an email warns instead, at the address given in step 1 of the setup. It's sent when the account has spent half of $3 in a month, or is heading for more than $3, which leaves room for the hosted zone. The month in which the domain renews goes over. Set `budgetDollars` to change that, in the same way as `budgetEmail`. Later deploys of the stack keep both values. AWS updates costs a few times a day, so the email can be hours late.

To stop the API at once, at the cost of the panel not working:

```bash
aws lambda put-function-concurrency --region eu-west-2 --function-name chess-analytics-prod-fetchUserAnalytics --reserved-concurrent-executions 0
```

`aws lambda delete-function-concurrency` with the same region and name starts it again.

## Alarms

The address from step 1 of the setup hears when a site stops working for players. A site can change its page so that the panel stops appearing and nothing is asked for, or change its API so that everything asked for fails, so there are two kinds of alarm for that. A third says when our own website breaks:

| Alarm                                                                 | Goes off when                                                     |
| --------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `chess-analytics-chesscom-quiet`, `chess-analytics-lichess-quiet`     | No lookup on that site has worked for 24 hours                    |
| `chess-analytics-website-quiet`                                       | Nobody has opened the website for 24 hours                        |
| `chess-analytics-chesscom-failing`, `chess-analytics-lichess-failing` | At least half of the lookups on that site have failed for 3 hours |
| `chess-analytics-website-failing`                                     | The website's own code has failed for one visitor                 |

- The live tests don't count, so they can't hide a problem or cause an alarm.
- A lookup answered with 400, 401 or 404 isn't a failure, because that usually means a name that isn't a player's, or an old Lichess token. If a site starts to answer everything that way, the 24-hour alarm still goes off.
- A change that affects only some players sets nothing off. Look at the dashboard for those.
- One error on the website is enough, because every kind that was logged in its first week was a real bug, and nobody was told. What doesn't count is a visitor whose line drops while Stockfish downloads, whose browser can't run it, or whose other extensions fail. A server that refuses Stockfish (`answered 403`) does count, because then nobody gets it.
- After an error on the website, no other email comes until at least a day has passed without one. AWS looks back further than the alarm's 24 hours when most of them have no data, and doesn't say how far. So a bug that many people meet sends one email, and so does someone who posts made-up errors to `/report`. There's no "OK" email, because a quiet day doesn't mean that the bug is fixed.

When one goes off, use the `check-production` skill, then `check-real-sites`. An alarm can't say which error it was: `check.sh` lists them under "Errors in the website's code".
