# Deploying the website

Merging a change to `site/` or `insights/` into `main` deploys the website to https://chessgameinsights.com with GitHub Actions, then smoke-tests it. The paths that count as a change are in `on.push.paths` in [`website.yml`](../.github/workflows/website.yml).

## First-time setup

This was done in December 2026. To do it again, such as for another domain or AWS account, first [set up AWS for the API](../api/DEPLOYING.md#setting-up-aws-from-scratch), because the website is in the same stack. Then, with admin credentials for the account:

1. **Register the domain** in the AWS console, under **Route 53 → Registered domains**. AWS makes its hosted zone, and doesn't refund or rename domains. To use another name, change `chessgameinsights.com` in `api/serverless.yml`, `api/site-certificate.yml`, `api/github-deploy.yml`, `.github/workflows/website.yml`, `site/.env` and `extensions/chrome/.env`.
2. **Let deploys manage the website.** In `api/`, deploy the permissions by hand:

   ```bash
   aws cloudformation deploy --region eu-west-2 --stack-name chess-analytics-github-deploy --template-file github-deploy.yml --capabilities CAPABILITY_NAMED_IAM
   ```

3. **Make the certificate.** CloudFront only takes certificates from `us-east-1`, so it has a stack of its own there, and `serverless.yml` reads its output. It takes a few minutes, and AWS renews it on its own. In `api/`:

   ```bash
   aws cloudformation deploy --region us-east-1 --stack-name chess-analytics-site-certificate --template-file site-certificate.yml --parameter-overrides hostedZoneId=$(aws route53 list-hosted-zones-by-name --dns-name chessgameinsights.com --max-items 1 --query "HostedZones[0].Id" --output text | cut -d/ -f3)
   ```

4. **Deploy the API, then the website:**

   ```bash
   gh workflow run api.yml --ref main
   gh workflow run website.yml --ref main
   ```

   The first makes the bucket, the CloudFront distribution and the domain's records, which takes a few minutes. The second waits up to 15 minutes for them, uploads the website and checks it. A merge that changes both `api/` and `site/` starts them by itself.

Without steps 2 and 3, the API's deploy fails and AWS rolls it back.

## How it's hosted

The website is a private S3 bucket behind CloudFront, declared in [`api/serverless.yml`](../api/serverless.yml) beside the API. Its only server code is `receiveReport`, which takes the website's counts and feedback at `/report`.

- **Cost:** CloudFront's always-free allowance is 1 TB of data and 10 million requests a month, and fetching from S3 is free. The bucket holds about 5 MB, which costs a fraction of a cent a month. CloudFront's flat-rate "Free" plan never charges for going over its allowance, but it doesn't include custom response headers, which the site's security headers need (checked 21 December 2026). Only the domain costs anything: about $16 a year, and $0.50 a month for its hosted zone.
- **Permissions:** the deploy role can only change, delete or clear the cache of distributions tagged `project: chess-analytics-prod`. CloudFront can't limit tagging the same way, so the role could still tag another distribution in the account first. Origin access controls and response headers policies can't be limited by name or tag at all.
- **Security:** the bucket blocks all public access, and only this distribution can read it, through origin access control. CloudFront redirects HTTP to HTTPS and adds a content security policy and the usual security headers. The policy is in `serverless.yml` and in `vite.config.js`, so the website's tests run under it: change both together.
- **Reports:** `/report` goes to `receiveReport` through its function URL, which only this distribution can call. That costs no API Gateway requests. Browsers have to send the SHA-256 of the body in `x-amz-content-sha256`, because CloudFront signs the request and Lambda doesn't accept unsigned bodies. Anyone can send reports, so the function refuses anything over 2 KB or that doesn't look right, and the counts are only as honest as the visitors.
- **Caching:** files under `assets/` have hashed names and are cached for a year. `index.html` is never cached. Every other file is cached for a day, and each deploy clears CloudFront's cache.
- **Address:** chessgameinsights.com is registered with Route 53, which made its hosted zone. `serverless.yml` adds the records. A CloudFront function sends www and CloudFront's own address to it. The deploy role can only change the A and AAAA records of those two names.
