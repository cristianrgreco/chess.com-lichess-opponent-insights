# Chess.com/Lichess Opponent Insights

Chrome extension:
https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg

- [`api/`](api): AWS Lambda backend that fetches and analyses an opponent's games from Chess.com and Lichess.
- [`extensions/chrome/`](extensions/chrome): the Chrome extension.

Requires Node 26 (see [`.nvmrc`](.nvmrc)) and Docker for the e2e tests.

## CI

- **Pull requests** run the deterministic tests: unit and screenshot e2e tests, with no calls to
  Chess.com or Lichess.
- **Merging to `main`** deploys API changes (then smoke tests the API for real), and adds extension changes to a draft
  release.
- **Publishing the draft release** submits the extension to the Chrome Web Store
  ([how releases work](extensions/chrome/RELEASING.md)).
- **Daily**, the [live tests](.github/workflows/live.yml) check the API and extension against the real Chess.com and
  Lichess APIs, to catch upstream changes.
