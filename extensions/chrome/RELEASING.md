# Releasing

Releases are automatic. Every push to `main` that touches the extension runs the unit and e2e tests and, if they
pass, publishes to the Chrome Web Store ([workflow](../../.github/workflows/chrome-extension.yml)):

1. Build the extension and hash what ships (everything in `dist/` except the manifest version).
2. If the hash matches the last release's, stop: nothing user-facing changed (e.g. a dev dependency update).
3. Work out the next version: one patch above the newest version the store has (published or in review), or the
   version in `manifest.json` if that's higher.
4. Upload and submit it for review. It's published automatically once Google approves it.
5. Create a GitHub release `chrome-vX.Y.Z` with the zip and the hash.

To release a new minor or major version, bump `version` in `manifest.json` (e.g. to `1.7.0`). Otherwise leave it alone:
patch versions are handled by the workflow, so `manifest.json` doesn't track every release.

To add a manual approval step before publishing, add required reviewers to the `chrome-web-store` environment in the
repository settings.

## One-time setup

The release job is skipped until the `CWS_PUBLISHER_ID` repository variable is set.

### Chrome Web Store API access

The workflow uses the [Chrome Web Store API v2](https://developer.chrome.com/docs/webstore/using-api) with a
[service account](https://developer.chrome.com/docs/webstore/service-accounts):

```bash
PROJECT_ID=your-gcp-project
gcloud services enable chromewebstore.googleapis.com iamcredentials.googleapis.com --project "$PROJECT_ID"
gcloud iam service-accounts create chrome-web-store-publisher --project "$PROJECT_ID"
```

In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole):

- **Account**: add the service account's email (`chrome-web-store-publisher@$PROJECT_ID.iam.gserviceaccount.com`).
  Only one service account can be added per publisher.
- **Publisher > Settings**: copy the publisher ID.

### GitHub authentication to Google Cloud

Preferably with Workload Identity Federation, so there's no long-lived key:

```bash
REPO=cristianrgreco/chess.com-lichess-opponent-insights
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')

gcloud iam workload-identity-pools create github --location=global --project "$PROJECT_ID"
gcloud iam workload-identity-pools providers create-oidc github-actions \
  --location=global --workload-identity-pool=github --project "$PROJECT_ID" \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository == '$REPO'"
gcloud iam service-accounts add-iam-policy-binding \
  "chrome-web-store-publisher@$PROJECT_ID.iam.gserviceaccount.com" --project "$PROJECT_ID" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"
```

Then set these repository variables (Settings > Secrets and variables > Actions > Variables):

| Variable                         | Value                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| `CWS_PUBLISHER_ID`               | The publisher ID from the dashboard                                                               |
| `CWS_SERVICE_ACCOUNT`            | `chrome-web-store-publisher@$PROJECT_ID.iam.gserviceaccount.com`                                  |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/providers/github-actions` |
| `CWS_EXTENSION_ID` (optional)    | Defaults to `ldopalelffalhfdpfnljnepkglbocdgg`                                                    |

The Chrome Web Store docs only describe service account keys and impersonation, not Workload Identity Federation. If
the store rejects the federated token, create a JSON key for the service account instead, store it in the
`CWS_SERVICE_ACCOUNT_KEY` secret, and leave `CWS_SERVICE_ACCOUNT` and `GCP_WORKLOAD_IDENTITY_PROVIDER` unset.

### Checking the setup locally

```bash
export CWS_PUBLISHER_ID=... CWS_EXTENSION_ID=ldopalelffalhfdpfnljnepkglbocdgg
export CWS_ACCESS_TOKEN=$(gcloud auth print-access-token \
  --impersonate-service-account="chrome-web-store-publisher@$PROJECT_ID.iam.gserviceaccount.com" \
  --scopes=https://www.googleapis.com/auth/chromewebstore)
node scripts/release/cli.mjs next-version manifest.json
```
