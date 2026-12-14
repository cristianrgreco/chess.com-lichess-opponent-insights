# Releasing

Merging to `main` drafts a release. Nothing reaches the Chrome Web Store until you publish the draft, so a release can
bundle as many changes as you like.

## Making a release

1. Open the draft in [releases](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/releases). It
   lists every change since the last release, and has the built extension attached.
2. Try it: download and unzip `chess-analytics-X.Y.Z.zip`, then load the folder with `Load unpacked` in
   `chrome://extensions/` and play a game on each site.
3. Edit the notes if you want to, then press **Publish release**. Edit them last: the next change merged to `main`
   replaces the draft.

That submits the same zip for review, and it goes live once Google approves it.

To release a new minor or major version, bump `version` in `manifest.json` (e.g. to `1.7.0`) rather than renaming the
draft, as the version is also inside the zip. Otherwise leave it alone: patch versions are handled by the workflow, so
`manifest.json` doesn't track every release.

The API isn't part of this: it deploys on every merge. API changes have to keep working with the extension version that
is in the store.

## How it works

**Drafting** ([workflow](../../.github/workflows/chrome-extension.yml)) runs on every push to `main` that touches the
extension, and daily, once the unit and e2e tests pass:

1. Build the extension and hash what ships (everything in `dist/` except the manifest version).
2. If the hash matches the latest release's, nothing user-facing has changed (e.g. a dev dependency update), so there's
   nothing to draft. Any draft left over, e.g. from a change that was reverted, is deleted.
3. Work out the next version: one patch above the latest release, or the version in `manifest.json` if that's higher.
4. If the draft already has that version and hash, leave it alone.
5. If `main` has moved on since the run started, stop: a later run drafts the latest commit. GitHub refuses to let a
   workflow tag an older commit whose workflow files have since changed.
6. Replace the draft with a new one, `chrome-vX.Y.Z`, with the zip and the hash.

**Submitting** ([workflow](../../.github/workflows/chrome-web-store.yml)) runs when a release is published, and daily. It
looks at the latest published release:

1. If the store already has that version, or a later one, stop.
2. If an earlier version is still in review, stop. The store only documents cancelling a review before submitting
   another, so the daily run submits it once the review is done.
3. Upload the release's zip and submit it for review.

## Configuration

Set up in December 2026:

| What                                                                                          | Where                                                                                                                                                       |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Cloud project                                                                          | `chess-analytics-516420` (no billing account needed)                                                                                                        |
| Service account, added in the Chrome Web Store dashboard under **Account**                    | `chrome-web-store-publisher@chess-analytics-516420.iam.gserviceaccount.com`                                                                                 |
| Workload Identity Federation (lets this repo's workflows act as the service account, keyless) | Pool `github`, provider `github-actions`, restricted to `cristianrgreco/chess.com-lichess-opponent-insights`                                                |
| Repository variables                                                                          | `CWS_PUBLISHER_ID`, `CWS_SERVICE_ACCOUNT`, `GCP_WORKLOAD_IDENTITY_PROVIDER`; optionally `CWS_EXTENSION_ID` (defaults to `ldopalelffalhfdpfnljnepkglbocdgg`) |

Drafting and submitting only run when `CWS_PUBLISHER_ID` is set, so they're skipped on forks.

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
node scripts/release/cli.mjs submission-state 1.6.4 # prints submitted, waiting or ready
```
