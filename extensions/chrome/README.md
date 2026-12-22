# Chrome Extension

Developed using [Vite + React](https://github.com/crxjs/chrome-extension-tools). Requires Node 26 (see [`.nvmrc`](../../.nvmrc)).

## Development

Start the development server locally:

```bash
npm run dev
```

Open Chrome and go to `chrome://extensions/` and click on `Load unpacked` and select the `dist` folder.

HMR is enabled, so you can edit the files in the `src` folder and the extension will be reloaded automatically.

> [!NOTE]
> If you make changes to the `manifest.json`, you need to restart the development server and refresh the extension in Chrome.

### The card after a game

Once a game is over, the extension runs Stockfish in a hidden page for a few seconds, then closes it, and shows a card that links to the [website](../../site). It only ever reads finished games. Stockfish is in `public/engine`, a link to the website's copy.

To try the card with a local website, start it with `npm run dev` in `site/`, then build the extension to link there:

```bash
VITE_SITE_URL=http://localhost:5180 npm run build
```

## Testing

| Command                             | What it runs                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm test`                          | Unit tests (`tests/unit`, Vitest + jsdom): components, hooks, page scraping, the background script, release tooling.                                                                             |
| `npm run test:e2e`                  | E2E tests (`tests/e2e`, Playwright): the built extension in Chromium, against local copies of the Lichess and Chess.com game pages with the API mocked. Docker required.                         |
| `npm run test:e2e:update-snapshots` | As above, updating the screenshot baselines. Review the image diffs before committing.                                                                                                           |
| `npm run test:e2e:native`           | The e2e tests without Docker, skipping screenshot comparisons. Handy for debugging (`-- --headed`, `-- --ui`).                                                                                   |
| `npm run test:e2e:live`             | The built extension against the real, deployed API and the real Chess.com/Lichess APIs. Set `LICHESS_PAT` to include Lichess. Runs daily and after API deploys.                                  |
| `npm run test:e2e:sites`            | The built extension on the live Chess.com and Lichess pages, in a visible browser. Complete any bot check by hand, then look at the screenshots in `test-results/sites`. `LICHESS_PAT` as above. |
| `npm run test:e2e:timing`           | Times page load to data, by phase, against the real APIs. Excludes the sites loading their own pages. `LICHESS_PAT` as above. Runs after the live tests.                                         |
| `npm run try:sites`                 | Opens the live Chess.com and Lichess pages with the built extension in a visible browser, for trying it by hand. `LICHESS_PAT` as above. Close the window to stop.                               |
| `npm run try:brave`                 | Opens Brave on macOS with the built extension, in a separate profile that stays signed in, for playing with it by hand. Quit it with Cmd+Q before running it again.                              |

The e2e tests compare screenshots pixel for pixel, so dependency updates that change how anything renders are caught.
They include the Chrome Web Store screenshots, so those always show the current design. The store listing is in
[`store/`](store), with a description and screenshots for each language.
The repo's README images, in [`readme/`](readme), are made and checked in the same way.
They run inside the [Playwright Docker image](https://playwright.dev/docs/docker) so that rendering is identical locally
and in CI; the image version follows the installed `@playwright/test` version.

Format and lint your code with:

```bash
npm run format
npm run lint
```

CI fails on any lint warning. The linter (ESLint) checks the rules of React hooks. Fix a violation the way the rule
intends, as the React docs describe, rather than disabling it.

## Languages

The extension is in English and Russian, following the browser's language. The text is in [`_locales`](_locales), in
[Chrome's format](https://developer.chrome.com/docs/extensions/reference/api/i18n). The unit tests check that both
languages have the same messages, and `tests/e2e/longest-phrases.spec.js` checks that they fit. The sites give opening
names in English. In Russian, the main name of the opening is translated with
[`src/shared/opening-families/ru.json`](src/shared/opening-families/ru.json), and the variation stays in English.

For `npm run test:e2e:sites`, set `EXTENSION_LANGUAGE=ru` to see the live pages in Russian. Without `LICHESS_PAT`, it
shows recorded data on Lichess.

## Releasing

Merging to `main` drafts a release, and publishing the draft submits it to the Chrome Web Store: see
[RELEASING.md](RELEASING.md).
