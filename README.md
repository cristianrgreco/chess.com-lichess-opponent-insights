# Chess.com/Lichess Opponent Insights

Chrome extension:
https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg

- [`api/`](api): AWS Lambda backend that fetches and analyses an opponent's games from Chess.com and Lichess.
- [`extensions/chrome/`](extensions/chrome): the Chrome extension.

Requires Node 26 (see [`.nvmrc`](.nvmrc)) and Docker for the integration and e2e tests.

## CI

- **Pull requests** run the deterministic tests: unit, integration and screenshot e2e tests, with no calls to
  Chess.com or Lichess.
- **Merging to `main`** deploys the API (then smoke tests it for real), and drafts a release of the extension if
  anything that ships has changed.
- **Publishing the draft release** submits the extension to the Chrome Web Store
  ([how releases work](extensions/chrome/RELEASING.md)).
- **Daily**, the [live tests](.github/workflows/live.yml) check the API and extension against the real Chess.com and
  Lichess APIs, to catch upstream changes.
