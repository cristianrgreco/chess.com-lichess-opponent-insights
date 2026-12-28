# Insights

Explains a finished game, for the website and for the extension's card. `README.md` says what each module does and how the insights are checked.

- **It only ever reads finished games.** Players whose games in progress are analysed could lose their accounts, so never add anything that could be used during a game.
- It returns facts, never sentences. The words for them are in `site/src/text`, in English and Russian, for the website and the card alike. The card's facts from `findFact` are the exception: their words are in the extension's `_locales`.
- Wrong insights are worse than none. A reason is only given when two searches agree, or a third, deeper one settles it. After changing how reasons are found, run the `try-on-real-games` skill, and follow "Checking on new games" in `README.md` for the score: the recorded games can't show how often the insights are right.
- When two searches agree on a reason but not on what it wins, `agreeOn` sets `gain` and `price` to `null`. When they don't agree on the reason, it becomes `better`, which has only the moves and the chances (`COMMON_FACTS`), because the rest belonged to the reason that was dropped. Every text about them has to work without them. A default in a parameter, such as `{ gain = [] }`, doesn't cover `null`: it made the website fail after a good move.
- A reason's `gain`, `price` and `piece` are what the other side of the move wins: in a player's own slip that's the opponent, and only the `misses…` kinds hold what the player could have won. Read the wrong way round, they made the card say "You've won a bishop" to a player who won a rook, so `winOf` in `site/src/game/quiz.js` reads the board instead. It compares the board before the slip with the board when the captures are over: from after the slip, a recapture looked like a win, and in the middle of an exchange, what they take back was missing.
- Without an engine, never judge a position. `findFact` only states what the rules of chess, the moves and the clocks prove. Facts about material or a missed piece were misleading in 39 of 303 real games, mostly "Holding on until move N", so those were removed or now need the engine.
- A chance is only 0 or 100 after checkmate. A forced mate counts as the most that the engine's score can say, 2% or 98%, as in Lichess's accuracy: players miss mates, and "Down to 0%, and you still won" contradicts itself.
- In a comeback or a saved draw, the turning point is the move that got the player out for good, so they're never losing again after it. If they got out bit by bit, there's none. The biggest swing can come before the lowest point, and then the card contradicts its own headline.
- The turning point never changes once it's shown. `analyseGame` checks the closest rival move too before naming one, in the same way for the card, the games list and the game's page, so they always agree. Don't retell the story later.
- On Lichess, a first clock at half the time means that the player went berserk, but only in an arena (`source`). In a Swiss the clock runs before the first move, so a player who was late looks the same. A link says `berserk=no` for the other games, and older cards' links, which don't, still go by the clock. The PGN names who went berserk, and the API reads it there, but it would nearly triple the website's list of games, which Lichess sends uncompressed (28 December 2026).
- `src/board.js` must not import chess.js. The extension's script on every page of both sites uses `board.js`, and only reading a finished game needs chess.js.
- Merging deploys the website with the new code at once, while installed extensions keep the old copy for days. So the website has to keep reading every link that an older card can make: the game (`handoff.js`), and the `card`, `from`, `move`, `version`, `why` and `board` that the extension adds after it. When the format changes, leave `tests/support/released-links.js` as it is, because it holds a link that installed extensions still make.

## Adding a reason to a finished game

1. Detect it in `src/explain.js`.
2. Prove it on the board in `tests/support/truth.js`. A reason without a check there passes unproven.
3. Write it in `site/src/text/en.js` and `ru.js`: `why_` and `their_`, `plain_` where players under 1000 need simpler words, and `tease_` if the usual sentence would give away the answer to the puzzle.
4. Add it to `REASONS` in `site/src/game/reasons.js`, with its pattern, its advice and whether it wins something. A test in `site/` fails while it or one of its messages is missing.
5. Update the snapshots with `npx vitest run -u` here, in `site/` and in `extensions/chrome/`, and read every changed line. The extension's card shows the reason too, so its longest text has to fit there: see "The card after a game" in `extensions/chrome/CLAUDE.md`.

If a change asks the engine something new, or replaces the engine, the tests here fail and say so: run `npm run record-games`, then `npm run record-examples` in `site/`, because the home page's examples ship with their answers. The website's browser tests replay the same answers, and don't fail without them: they ask the real Stockfish instead, and become slow.

When results that browsers have already saved should be replaced, raise `ANALYSIS_VERSION` in `site/src/storage/saved.js`.
