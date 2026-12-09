# Releasing

Releases are automatic. Every push to `main` that touches the extension, and a daily run, runs the unit and e2e tests
and, if they pass, publishes to the Chrome Web Store ([workflow](../../.github/workflows/chrome-extension.yml)):

1. Build the extension and hash what ships (everything in `dist/` except the manifest version).
2. If the hash matches the last release's, stop: nothing user-facing changed (e.g. a dev dependency update).
3. Work out the next version: one patch above the newest version the store has (published or in review), or the
   version in `manifest.json` if that's higher.
4. If a version is still in review, stop. The store only documents cancelling a review before submitting another, so
   instead the daily run releases once the review is done, with everything merged in the meantime.
5. If `main` has moved on since the run started, stop: a later run releases the latest commit. This also avoids GitHub
   refusing to tag an older commit whose workflow files have since changed.
6. Upload and submit it for review. It's published automatically once Google approves it.
7. Create a GitHub release `chrome-vX.Y.Z` with the zip and the hash.

To release a new minor or major version, bump `version` in `manifest.json` (e.g. to `1.7.0`). Otherwise leave it alone:
patch versions are handled by the workflow, so `manifest.json` doesn't track every release.

To add a manual approval step before publishing, add required reviewers to the `chrome-web-store` environment in the
repository settings.

## Configuration

Set up in December 2026:

| What                                                                                          | Where                                                                                                                                                       |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Cloud project                                                                          | `chess-analytics-516420` (no billing account needed)                                                                                                        |
| Service account, added in the Chrome Web Store dashboard under **Account**                    | `chrome-web-store-publisher@chess-analytics-516420.iam.gserviceaccount.com`                                                                                 |
| Workload Identity Federation (lets this repo's workflows act as the service account, keyless) | Pool `github`, provider `github-actions`, restricted to `cristianrgreco/chess.com-lichess-opponent-insights`                                                |
| Repository variables                                                                          | `CWS_PUBLISHER_ID`, `CWS_SERVICE_ACCOUNT`, `GCP_WORKLOAD_IDENTITY_PROVIDER`; optionally `CWS_EXTENSION_ID` (defaults to `ldopalelffalhfdpfnljnepkglbocdgg`) |

The release job only runs when `CWS_PUBLISHER_ID` is set, so it's skipped on forks.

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
- **Publisher > Settings**: copy the publisher ID.
- Publishing requires 2-step verification on the Google account.

Then set the repository variables (Settings > Secrets and variables > Actions > Variables), or:

```bash
gh variable set CWS_PUBLISHER_ID --body "<publisher ID>"
gh variable set CWS_SERVICE_ACCOUNT --body "<printed above>"
gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER --body "<printed above>"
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
node scripts/release/cli.mjs next-version manifest.json # prints the version the next release would get
```
