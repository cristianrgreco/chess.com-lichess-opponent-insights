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

## Hosting the website

The website, in `site/`, is a private S3 bucket behind CloudFront, declared in `serverless.yml` beside the API. Nothing about it needs a server.

- **Cost:** CloudFront's always-free allowance is 1 TB of data and 10 million requests a month, and fetching from S3 is free. The bucket holds about 5 MB, which costs a fraction of a cent a month. To pay nothing at all, switch the distribution to CloudFront's flat-rate "Free" plan in the console: it includes 5 GB of S3 storage and never charges for going over its allowance (checked 20 December 2026).
- **Permissions:** the deploy role can only change, delete or clear the cache of distributions tagged `project: chess-analytics-prod`. CloudFront can't limit tagging the same way, so the role could still tag another distribution in the account first. Origin access controls and response headers policies can't be limited by name or tag at all.
- **Security:** the bucket blocks all public access, and only this distribution can read it, through origin access control. CloudFront redirects HTTP to HTTPS and adds a content security policy and the usual security headers. The policy is in `serverless.yml` and in `site/vite.config.js`, so the website's tests run under it: change both together.
- **Caching:** files under `assets/` have hashed names and are cached for a year. `index.html` is never cached. Every other file is cached for a day, and each deploy clears CloudFront's cache.

To host it the first time:

1. Deploy `github-deploy.yml` by hand, as in step 1 above. It lets the deploy role manage the bucket and the distribution.
2. Set the repo variable that turns the website on, deploy the API to create the bucket and the distribution, then deploy the website:

   ```bash
   gh variable set WEBSITE_HOSTED --body true
   gh workflow run api.yml --ref main
   gh workflow run website.yml --ref main
   ```

   Until `WEBSITE_HOSTED` is `true`, the API's deploys leave the website out, so merging changes nothing in AWS. Setting it back to anything else deletes the bucket and the distribution on the next API deploy.

3. Find the address with `aws cloudformation describe-stacks --stack-name chess-analytics-prod --query "Stacks[0].Outputs[?OutputKey=='siteUrl'].OutputValue" --output text`.

After that, merging a change to `site/` or `insights/` deploys the website and smoke-tests it. Build the extension with `VITE_SITE_URL` set to that address for its card to link there.
