# Deploying

Merging a change to the API into `main` deploys it with GitHub Actions, then runs the live tests against the deployed API. The paths that count as a change are in `on.push.paths` in [`api.yml`](../.github/workflows/api.yml).

The deploy job signs in to AWS as the `chess-analytics-github-deploy` role through GitHub's OIDC, so the repo holds no AWS keys.

To deploy by hand, with admin credentials for the account:

```bash
npm run deploy
```

## Setting up AWS from scratch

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

## Changing what deploys may do

Edit `github-deploy.yml`, then deploy it with step 1 above before merging the pull request that needs it.

## The website

The website's bucket, CloudFront distribution and domain records are in `serverless.yml` too, so the API's deploy makes them. Setting it up, and how it's hosted, is in [the website's own guide](../site/DEPLOYING.md).
