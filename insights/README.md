# Insights

Explains a finished chess game: what kind of game it was, which moves mattered and why. The website and the Chrome extension both use it.

It returns facts, not sentences, so each language can be written properly. For example, `{ kind: "fork", targets: ["q", "n"] }`.

## Modules, and the words they use

| Module                 | What it does                                                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `parsers/`, `game.js`  | Read a finished game from Chess.com or Lichess into one shape, with every position.                                                                  |
| `hook.js`, `missed.js` | Find the **hook**: the most striking thing about the game, found without an engine.                                                                  |
| `chances.js`           | Turns the engine's score of a position into a **chance**: how likely the player is to win, from 0 to 100.                                            |
| `story.js`             | Tells the **story**: what kind of game it was, and its **turn**, the move that decided it. Also picks the **moments**: the other moves worth a look. |
| `explain.js`           | Gives a move its **reason**, such as a fork or a missed mate.                                                                                        |
| `analysis.js`          | Asks the engine, and puts all of this together (`analyseGame`). Also explains a move that wasn't played (`explainTry`).                              |
| `best-move.js`         | Finds the player's **best move** in a game they won: the one that took a chance, when any other move would have given much of it back.               |
| `at-your-level.js`     | Says how many players at the same level avoid a slip, from the moves that they're likely to play.                                                    |
| `people/`              | Says how likely players of one rating are to play each move, with a small neural network.                                                            |
| `spotted.js`           | Finds the threats that the player met and the chances that they took, where many at their level wouldn't have.                                       |
| `progress.js`          | Says how far the engine has got with that, for the website and the card to show meanwhile.                                                           |
| `handoff.js`           | Packs a whole game into a link, the **handoff** from the extension's card to the website.                                                            |
| `answers.js`           | Packs Stockfish's answers into that link too, so that the website doesn't read the same game again.                                                  |

## Two kinds of insight

- **With an engine** (`analyseGame`): the whole story, for the website and the extension's card. It reads every position quickly, looks again at the biggest swings, then explains the moves that mattered. A reason is only given when a quick search and one four times deeper agree, or when a third search, deeper still, backs one of them.
- **Without an engine** (`findFact`): one thing that needs no judgement, from the rules of chess, the moves and the clocks, such as a missed mate in one. The card uses it when the engine can't run. `findHook` also spots pieces that could be taken, which `analyseGame` checks with the engine.

An engine is anything with `evaluate(fen, nodes, onLooked)` that resolves to `{ cp, mate, pv }`, from the side to move. While it searches, it can call `onLooked` with the number of positions that it has looked at so far.

## Players at your level

Maia's networks say how likely Lichess players of about one rating are to play each move. `findShareSlipping` adds up the moves that would have lost at least half as much as the player's own slip, and `countWhoAvoid` turns that into "9 in 10 players at your level avoid this mistake", or "Only 2 in 10 players at your level do better here".

Measured on 1 January 2027, on games of Lichess players that we had collected:

- The network's favourite move was the one played in 50% of 2,607 positions, and in 46 to 55% at every level, as its authors report.
- In 3,016 positions, players slipped about as often as it says: 1% where it said under 2%, 16% for 10 to 15%, 32% for 30 to 40%, and 83% for over 90%. So its high shares are a little too high (`OVERSTATED`). For a move that was played, they're a little too low (`AMONG_THOSE_WHO_SLIPPED`), because players who just did it do it more often.
- Under 1100 it doesn't know how often beginners slip, and over 1900 it expects too many slips, so each end of the scale says nothing that it can't know (`KNOWN`).
- On Chess.com, the network that fits a player best is about 300 points above their rating there.

Between 4 and 7 in 10, it says nothing, because that helps nobody.

## Tests

`npm test` needs no engine. `tests/fixtures/games.json` has real public games without names, dates or IDs, and `engine-answers.json` has the engine's recorded answers for 62 of them. `peoples-guesses.json` has what Maia expected in the positions that it was asked about.

- `stories.test.js` compares each recorded game with its snapshot. Read every changed line before updating them with `npx vitest run -u`.
- It also replays every claim on the board: the piece is there, the capture is legal, the mate is real. Add a check to `tests/support/truth.js` for each new reason.

If a change asks the engine something new, or replaces the engine, the tests say so. Run `npm run record-games` (about three minutes), which uses the engine in `site/public/engine` and the networks in `site/public/people`, and keeps its checksum with the answers. Then run `npm run record-examples` in `site/`, which takes the answers for the home page's examples from there.

## Checking on new games

The recorded games can't show how often the insights are right, because the code was written while looking at them. On 20 December 2026 we checked 306 other public games, from ratings of about 100 to 2900, with the full-size Stockfish 19 at 1,000,000 nodes a position. It has a different, much larger network than the one we ship. We read every explanation that it objected to.

- On the last 106 games, which no fix had been based on, about 97% of 455 explanations were right, and 13 were wrong or misleading. Five of those were claims that a passed pawn was hard to stop, so that reason is gone.
- The same check found false headlines, such as "They were better all the way through" for a player who had been winning for most of the game. Every headline now has its own check in `tests/support/truth.js`, and none of the 306 games fails it.

To repeat it, take new games, analyse them, and compare each explanation's swing, best move, reply and reason with the larger engine's. Use games that no fix was based on for the score.
