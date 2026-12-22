# Insights

Explains a finished game, for the website and for the extension's card. `README.md` says what each module does and how the insights are checked.

- **It only ever reads finished games.** Players whose games in progress are analysed could lose their accounts, so never add anything that could be used during a game.
- It returns facts, never sentences. The words for them are in `site/src/text`, in English and Russian, for the website and the card alike. The card's facts from `findFact` are the exception: their words are in the extension's `_locales`.
- Wrong insights are worse than none. A reason is only given when two searches agree, or a third, deeper one settles it. After changing how reasons are found, follow "Checking on new games" in `README.md`: the recorded games can't show how often the insights are right.
- Without an engine, never judge a position. `findFact` only states what the rules of chess, the moves and the clocks prove. Facts about material or a missed piece were misleading in 39 of 303 real games, mostly "Holding on until move N", so those were removed or now need the engine.
- The turning point never changes once it's shown. `analyseGame` checks the closest rival move too before naming one, in the same way for the card, the games list and the game's page, so they always agree. Don't retell the story later.
- Merging deploys the website with the new code at once, while installed extensions keep the old copy for days. So the website has to keep reading every link that an older card can make: the game (`handoff.js`), and the `card`, `from`, `move` and `board` that the extension adds after it.

## Adding a reason to a finished game

1. Detect it in `src/explain.js`.
2. Prove it on the board in `tests/support/truth.js`. A reason without a check there passes unproven.
3. Write it in `site/src/text/en.js` and `ru.js`: `why_` and `their_` always, since a missing one breaks the page, `plain_` where players under 1000 need simpler words, and `tease_` if the usual sentence would give away the answer to the puzzle.
4. Give it a pattern in `BY_REASON` (`site/src/game/patterns.js`) and a piece of advice in `ADVICE` (`site/src/text/describe.js`).
5. Update the snapshots with `npx vitest run -u` here, in `site/` and in `extensions/chrome/`, and read every changed line. The extension's card shows the reason too, so its longest text has to fit there: see "The card after a game" in `extensions/chrome/CLAUDE.md`.

If a change asks the engine something new, the tests say so: run `npm run record-games`. When results that browsers have already saved should be replaced, raise `ANALYSIS_VERSION` in the website's `saved.js`.
