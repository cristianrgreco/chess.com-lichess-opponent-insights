# Insights

Explains a finished chess game: what kind of game it was, which moves mattered and why. The website and the Chrome extension both use it.

It returns facts, not sentences, so each language can be written properly. For example, `{ kind: "fork", targets: ["q", "n"] }`.

## Two kinds of insight

- **Without an engine** (`findHook`): the one thing to show on the extension's card after a game. It uses only the rules of chess, the moves and the clocks. Chess.com doesn't allow engine analysis in extensions, so the extension must not import anything that needs an engine.
- **With an engine** (`analyseGame`): the whole story, for the website. It reads every position quickly, looks again at the biggest swings, then explains the moves that mattered. A reason is only given when a quick search and one four times deeper agree.

An engine is anything with `evaluate(fen, nodes)` that resolves to `{ cp, mate, pv }`, from the side to move.

## Tests

`npm test` needs no engine. `tests/fixtures/games.json` has real public games without names, dates or IDs, and `engine-answers.json` has the engine's recorded answers for 60 of them.

- `stories.test.js` compares each recorded game with its snapshot. Read every changed line before updating them with `npx vitest run -u`.
- It also replays every claim on the board: the piece is there, the capture is legal, the mate is real. Add a check to `tests/support/truth.js` for each new reason.

If a change asks the engine something new, the tests say so. Run `npm run record-games` (about a minute and a half), which uses the engine in `site/public/engine`.
