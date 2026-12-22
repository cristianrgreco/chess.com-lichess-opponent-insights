# Releasing

Merging to `main` adds the change to a draft release. Nothing reaches the Chrome Web Store until you publish the draft,
so a release can bundle as many changes as you like. The version goes up by a minor version if any of its pull requests
has the `enhancement` label, and by a patch version if not. For a new major version, change the tag and title first,
e.g. to `chrome-v2.0.0`.

## A release

Most releases only change the extension:

1. Open the draft in [releases](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/releases). It
   lists the pull requests merged since the last release that change what ships.
2. Try it: on an up-to-date `main`, run `npm ci && npm run try:brave` in `extensions/chrome`, and play a game on each
   site in the window it opens. It keeps you signed in for the next time. Without Brave, use `npm run try:sites`, which
   starts signed out every time.
3. Press **Publish release**. This tags the latest commit on `main`, runs the tests on it, signs it, uploads it to the
   store and submits it for review. It goes live once Google approves it.

Claude can do this with you with the `release` skill.

## A release that changes the store listing

If the draft has a section called **With store listing changes to upload**, or the release adds a language, the listing
in [`store/`](store) has to go into the same submission. The Chrome Web Store API can't change the listing, and Chrome
doesn't let extensions control the dashboard, so that part is by hand:

1. Open the draft and try it, as above.
2. Upload the package to the store's draft: run the **Chrome extension** workflow on `main` from the Actions tab, or
   `gh workflow run chrome-extension.yml --ref main`. Its **Upload to the Chrome Web Store draft** job builds `main`
   with the draft's version and uploads it without submitting. A new language now appears in the dashboard.
3. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), under **Store listing**, paste each
   language's description from `store/<language>/description.txt`. Put the English screenshots under **Global
   screenshots**, each other language's under its **Localised screenshots**, and `store/promo/small-tile.png` under
   **Small promo tile**. Save the draft, but don't submit it.
4. Press **Publish release**. The job sees that the tagged commit is already in the store's draft and only submits it,
   listing included. If something was merged since step 2, it uploads the tagged commit first.

Claude can take you through this with the `release-with-store-listing` skill: it runs the workflows and prepares each
change for you to make. To change only the listing, do step 3 and press **Submit for review** in the dashboard.

## When something goes wrong

If the last version is still in review, the submit job fails and says so, as the store only documents cancelling a
review before submitting another version. Re-run it once the review is done.

If the job fails after uploading, the store's draft already holds the package, and the listing if you changed it. Submit
it yourself with **Submit for review** in the dashboard, choosing to publish once approved.

## How it fits together

The API isn't part of this: API changes deploy when they're merged. They have to keep working with every extension
version people still have installed, not only the one in the store. Chrome updates most people within a day or two of a
release, but older versions keep calling the API for longer.

[Release Drafter](https://github.com/release-drafter/release-drafter) maintains the draft
([config](../../.github/release-drafter.yml)), and the [workflow](../../.github/workflows/chrome-extension.yml) does the
rest. The version in `manifest.json` is only used for local builds.

## Configuration

Set up in December 2026:

| What                                                                                          | Where                                                                                                                                                       |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Cloud project                                                                          | `chess-analytics-516420` (no billing account needed)                                                                                                        |
| Service account, added in the Chrome Web Store dashboard under **Account**                    | `chrome-web-store-publisher@chess-analytics-516420.iam.gserviceaccount.com`                                                                                 |
| Workload Identity Federation (lets this repo's workflows act as the service account, keyless) | Pool `github`, provider `github-actions`, restricted to `cristianrgreco/chess.com-lichess-opponent-insights`                                                |
| Repository variables                                                                          | `CWS_PUBLISHER_ID`, `CWS_SERVICE_ACCOUNT`, `GCP_WORKLOAD_IDENTITY_PROVIDER`; optionally `CWS_EXTENSION_ID` (defaults to `ldopalelffalhfdpfnljnepkglbocdgg`) |
| Signing key, opted in on the dashboard under **Package > Verified CRX Uploads**               | `CWS_SIGNING_KEY` secret in the `chrome-web-store` environment, which only `main` and `chrome-v*` tags can use                                              |

The submit job only runs when `CWS_PUBLISHER_ID` is set, so it's skipped on forks.

The store only accepts packages signed with the signing key. Keep a copy of it outside GitHub, which can't show a secret
again. If it's lost, Chrome Web Store support has to replace it, which can take up to a week, and no update can be
submitted until then.

The Chrome Web Store docs only describe service account keys and impersonation, not Workload Identity Federation. If
the store rejects the federated token, create a JSON key for the service account instead, store it in the
`CWS_SERVICE_ACCOUNT_KEY` secret, and delete the `CWS_SERVICE_ACCOUNT` and `GCP_WORKLOAD_IDENTITY_PROVIDER` variables.

### Recreating it

The workflow uses the [Chrome Web Store API v2](https://developer.chrome.com/docs/webstore/using-api) with a
[service account](https://developer.chrome.com/docs/webstore/service-accounts). In
[Cloud Shell](https://console.cloud.google.com/?cloudshell=true) (or anywhere with `gcloud`):

```bash
PROJECT_ID=chess-analytics-516420
REPO=cristianrgreco/chess.com-lichess-opponent-insights
SA=chrome-web-store-publisher@$PROJECT_ID.iam.gserviceaccount.com
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')

gcloud services enable chromewebstore.googleapis.com iamcredentials.googleapis.com
gcloud iam service-accounts create chrome-web-store-publisher

gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc github-actions \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository == '$REPO'"
gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"

echo "CWS_SERVICE_ACCOUNT=$SA"
echo "GCP_WORKLOAD_IDENTITY_PROVIDER=projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github-actions"
```

In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole):

- **Account**: add the service account's email. Only one service account can be added per publisher.
- **Publisher > Settings**: copy the publisher ID. Turn on **Visibility** under **Item support**, and the emails for
  **Item support issue received** and **Item review completed**, then press **Save changes**.
- **Store listing**: leave **Support URL** empty. With an address there, the store sends players to it instead of
  showing its own support form, which is where "Report a problem" in the extension leads.
- Publishing requires 2-step verification on the Google account.

Then set the repository variables (Settings > Secrets and variables > Actions > Variables), or:

```bash
gh variable set CWS_PUBLISHER_ID --body "<publisher ID>"
gh variable set CWS_SERVICE_ACCOUNT --body "<printed above>"
gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER --body "<printed above>"
```

Create the signing key, give it to the release jobs, and print its public key:

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out signing-key.pem
gh secret set CWS_SIGNING_KEY --env chrome-web-store < signing-key.pem
openssl rsa -in signing-key.pem -pubout
```

In the dashboard, under **Package > Verified CRX Uploads**, press **Opt In** and paste the public key. Keep
`signing-key.pem` somewhere safe outside the repository, then delete it.

Let only `main` and release tags use the `chrome-web-store` environment, and so the key:

```bash
gh api -X PUT "repos/{owner}/{repo}/environments/chrome-web-store" \
  -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST "repos/{owner}/{repo}/environments/chrome-web-store/deployment-branch-policies" -f name=main -f type=branch
gh api -X POST "repos/{owner}/{repo}/environments/chrome-web-store/deployment-branch-policies" -f name='chrome-v*' -f type=tag
```

### Checking access

To check the service account can reach the listing, let your own account impersonate it (once), then fetch the item's
status. New IAM permissions can take a couple of minutes to apply.

```bash
gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --role=roles/iam.serviceAccountTokenCreator --member="user:$(gcloud config get-value account)"

export CWS_PUBLISHER_ID=<publisher ID> CWS_EXTENSION_ID=ldopalelffalhfdpfnljnepkglbocdgg
export CWS_ACCESS_TOKEN=$(gcloud auth print-access-token --impersonate-service-account="$SA" \
  --scopes=https://www.googleapis.com/auth/chromewebstore)
node scripts/release/cli.mjs version-in-review # prints nothing if no version is in review
```
