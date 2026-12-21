# Insights

Explains a finished chess game: what kind of game it was, which moves mattered and why. The website and the Chrome extension both use it.

It returns facts, not sentences, so each language can be written properly. For example, `{ kind: "fork", targets: ["q", "n"] }`.

## Two kinds of insight

- **With an engine** (`analyseGame`): the whole story, for the website and the extension's card. It reads every position quickly, looks again at the biggest swings, then explains the moves that mattered. A reason is only given when a quick search and one four times deeper agree, or when a third search, deeper still, backs one of them.
- **Without an engine** (`findFact`): one thing that needs no judgement, from the rules of chess, the moves and the clocks, such as a missed mate in one. The card uses it when the engine can't run. `findHook` also spots pieces that could be taken, which `analyseGame` checks with the engine.

An engine is anything with `evaluate(fen, nodes)` that resolves to `{ cp, mate, pv }`, from the side to move.

## Tests

`npm test` needs no engine. `tests/fixtures/games.json` has real public games without names, dates or IDs, and `engine-answers.json` has the engine's recorded answers for 60 of them.

- `stories.test.js` compares each recorded game with its snapshot. Read every changed line before updating them with `npx vitest run -u`.
- It also replays every claim on the board: the piece is there, the capture is legal, the mate is real. Add a check to `tests/support/truth.js` for each new reason.

If a change asks the engine something new, the tests say so. Run `npm run record-games` (about two and a half minutes), which uses the engine in `site/public/engine`.

## Checking on new games

The recorded games can't show how often the insights are right, because the code was written while looking at them. On 20 December 2026 we checked 306 other public games, from ratings of about 100 to 2900, with the full-size Stockfish 19 at 1,000,000 nodes a position. It has a different, much larger network than the one we ship. We read every explanation that it objected to.

- On the last 106 games, which no fix had been based on, about 97% of 455 explanations were right, and 13 were wrong or misleading. Five of those were claims that a passed pawn was hard to stop, so that reason is gone.
- The same check found false headlines, such as "They were better all the way through" for a player who had been winning for most of the game. Every headline now has its own check in `tests/support/truth.js`, and none of the 306 games fails it.

To repeat it, take new games, analyse them, and compare each explanation's swing, best move, reply and reason with the larger engine's. Use games that no fix was based on for the score.
