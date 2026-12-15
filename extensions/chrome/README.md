# Chrome Extension

Developed using [Vite + React](https://crxjs.dev/vite-plugin/). Requires Node 26 (see [`.nvmrc`](../../.nvmrc)).

## Development

Start the development server locally:

```bash
npm run dev
```

Open Chrome and go to `chrome://extensions/` and click on `Load unpacked` and select the `dist` folder.

HMR is enabled, so you can edit the files in the `src` folder and the extension will be reloaded automatically.

> [!NOTE]
> If you make changes to the `manifest.json`, you need to restart the development server and refresh the extension in Chrome.

## Testing

| Command                             | What it runs                                                                                                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                          | Unit tests (`tests/unit`, Vitest): components, hooks, page scraping, fetching and analysing games, the background script, release tooling.                                                                                                                                              |
| `npm run test:e2e`                  | E2E tests (`tests/e2e`, Playwright): the built extension in Chromium, against local copies of the Lichess and Chess.com game pages, with the sites' APIs mocked. Docker required.                                                                                                       |
| `npm run test:e2e:update-snapshots` | As above, updating the screenshot baselines. Review the image diffs before committing.                                                                                                                                                                                                  |
| `npm run test:e2e:native`           | The e2e tests without Docker, skipping screenshot comparisons. Handy for debugging (`-- --headed`, `-- --ui`).                                                                                                                                                                          |
| `npm run test:live`                 | Live tests (`tests/live`, Vitest in Node): the extension's fetching code against the real Chess.com and Lichess APIs, with a User-Agent that names this project, as both sites ask of scripts. Checks that Chess.com's API lets chess.com pages read it, and times lookups. Runs daily. |
| `npm run test:e2e:sites`            | The built extension on the live Chess.com and Lichess pages, with recorded data, in a visible browser. Complete any bot check by hand, then look at the screenshots in `test-results/sites`.                                                                                            |
| `npm run try:sites`                 | Opens the live Chess.com and Lichess pages with the built extension in a visible browser, for trying it by hand. Chess.com's API may turn it away: for real data, load `dist` in your own Chrome. Close the window to stop.                                                             |

The e2e tests compare screenshots pixel for pixel, so dependency updates that change how anything renders are caught.
They include the Chrome Web Store screenshots, so those always show the current design. The store listing is in
[`store/`](store), with a description and screenshots for each language.
They run inside the [Playwright Docker image](https://playwright.dev/docs/docker) (linux/arm64) so that rendering is
identical locally and in CI; the image version follows the installed `@playwright/test` version.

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

For `npm run test:e2e:sites`, set `EXTENSION_LANGUAGE=ru` to see the live pages in Russian.

The sites' APIs turn away automated browsers: Lichess answers 404 to `HeadlessChrome`, and Chess.com's Cloudflare
challenges them. So the live tests run the fetching code in Node, the e2e tests mock the APIs, and real data in a real
browser is checked by hand before each release, in your own Chrome (see [RELEASING.md](RELEASING.md)).

## Releasing

Merging to `main` drafts a release, and publishing the draft submits it to the Chrome Web Store: see
[RELEASING.md](RELEASING.md).
