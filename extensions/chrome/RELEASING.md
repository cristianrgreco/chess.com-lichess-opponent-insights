# Releasing

Merging to `main` adds the change to a draft release. Nothing reaches the Chrome Web Store until you publish the draft,
so a release can bundle as many changes as you like.

1. Open the draft in [releases](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/releases). It
   lists the pull requests merged since the last release that change what ships.
2. Try it in your own Chrome: on an up-to-date `main`, run `npm ci && npm run build` in `extensions/chrome`. In your own Chrome, turn off the store version at `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose `extensions/chrome/dist`. Play a game on each site, then remove the unpacked copy and turn the store version back on. The sites' APIs turn away automated
   browsers, so this is the one check of real data in a real browser.
3. Upload the package to the store's draft: run the **Chrome extension** workflow on `main` from the Actions tab, or
   `gh workflow run chrome-extension.yml --ref main`. Its **Upload to the Chrome Web Store draft** job builds `main`
   with the draft's version and uploads it without submitting.
4. If the draft has a section called **With store listing changes to upload**, or the release adds a language, update
   the listing in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), under **Store listing**,
   from [`store/`](store): for each language in the dropdown, the description and screenshots in that language's
   folder. A new language is in the dropdown once step 3 has uploaded a package with it. Then save the draft. The
   Chrome Web Store API can't change the listing. The name and short description come from [`_locales`](_locales),
   which ship with the package.
5. Press **Publish release**. The version goes up by a minor version if any of the pull requests has the `enhancement`
   label, and by a patch version if not. For a new major version, change the tag and title first, e.g. to
   `chrome-v2.0.0`.

Claude can take you through all of this with the `release` skill. It runs the workflows, and prepares the listing
changes for you to make in the dashboard: Chrome doesn't let extensions control Chrome Web Store pages.

Publishing tags the latest commit on `main`, runs the unit and e2e tests on it and submits the store's draft for review,
listing included. If that commit isn't the one step 3 uploaded, because something was merged since, it builds and
uploads the tagged commit first. It goes live once Google approves it.

If the last version is still in review, the submit job fails and says so, as the store only documents cancelling a
review before submitting another version. Re-run it once the review is done.

The API isn't part of this: it deploys on every merge. API changes have to keep working with every extension version
people still have installed, not only the one in the store. Chrome updates most people within a day or two of a release,
but older versions keep calling the API for longer.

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

The submit job only runs when `CWS_PUBLISHER_ID` is set, so it's skipped on forks.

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
node scripts/release/cli.mjs version-in-review # prints nothing if no version is in review
```
