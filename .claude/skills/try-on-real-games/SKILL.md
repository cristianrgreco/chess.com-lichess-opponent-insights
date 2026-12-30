---
name: try-on-real-games
description: Try an insight, a label, a threshold or a parser on the games of random real players from Chess.com and Lichess, to see how often it shows, how often it's wrong and whether it's only luck. Use before proposing or building an insight, when choosing a threshold, after changing the analysis, an explanation, a "Next time" tip or what's read from the sites, after changing the computer or the goals on the Practice page, when asked whether something is true, useful or common, or when the user pastes a link to a game whose explanation looks wrong.
---

# Try it on real games

The recorded games can't show how often something shows or is right, because the code was written while looking at them. This takes random players from both sites, runs our own code on their games and answers one question about each.

```bash
node .claude/skills/try-on-real-games/try.mjs "$CLAUDE_JOB_DIR/tmp/<name>" games
node .claude/skills/try-on-real-games/try.mjs "$CLAUDE_JOB_DIR/tmp/<name>" opponents
```

- **`games`** is for what we say about a finished game. It analyses two games of each player with the Stockfish that we ship, and checks every explanation with `insights/tests/support/truth.js`, and every "Next time" tip with `site/tests/support/advice-claims.js`. `npm ci` has to have run in `site`, `insights` and `extensions/chrome`.
- **`opponents`** is for what the panels say. It looks each player up with the code in `api/`, as the deployed API would, and passes the answer to the panels' code.

The first run takes about a minute, for 16 games or 20 players. It keeps every answer in the folder, so the next runs take seconds, ask the sites nothing, and use the same games. That way, you can compare two thresholds or two versions of the code.

## Ask your question

The first run writes `games.mjs` or `opponents.mjs` in the folder, with an example. Change its `ask` and run it again. It returns:

- `says`: what a player would be shown, as a short label, or `null` for nothing. The table counts these by site and rating.
- `wrong`: why it's false, if you can tell.
- `detail`: the sentence to read in the examples.

`ask` gets `game`, `analysis`, `sentences` and `checks` for games, and `summary`, `insights` and the API's `answer` for opponents, and `player` for both. Write a new insight in `ask` first, and move it into the code once it has earned it.

## Read the answer

1. **Read the examples**, every time. Open some of the games. A check only finds the mistakes that somebody thought of.
2. **How often does it show?** Something that almost everyone gets says nothing about this opponent, and something for one in a hundred is rarely worth building.
3. **Is it luck?** For opponents, the "by luck" column deals the same results to the openings at random, 50 times. If the label shows about as often there, it doesn't tell the player anything. This only makes sense for what depends on the results by opening. For anything else, find a comparison of your own, such as the first half of the games against the second.
4. **Is the sample big enough?** 16 games are enough to see something break, not to give a share. `--more 25` adds that many players from each site to the same folder. Each game takes about 12 seconds of one engine, and four run at once, so run larger samples in the background. For a share within about 10 points, you need about 100 answers.

To say how often the explanations are right, use games that no fix was based on, and a larger engine: see "Checking on new games" in `insights/README.md`.

## After changing an explanation or a tip

Keep what the old code says before you change it, then see what's different. Read every changed sentence with its game open.

```bash
node .claude/skills/try-on-real-games/try.mjs "$CLAUDE_JOB_DIR/tmp/<name>" games --keep before
node .claude/skills/try-on-real-games/try.mjs "$CLAUDE_JOB_DIR/tmp/<name>" games --against before
```

- 66 games (`--more 17` on the first run) showed 6 changed explanations in 296. With 16 you may see none.
- Look for sentences that are true but don't fit. "Look at every capture they have" passed every check while the move was a check, because nobody had written that check. When you find such a sentence, add its claim to `advice-claims.js`.

**When a mistake both loses something and misses a win**, we tell whichever cost more chance. After changing that rule or the reasons that it chooses from, see whether a deeper search chooses the same:

```bash
node .claude/skills/try-on-real-games/check-causes.mjs "$CLAUDE_JOB_DIR/tmp/<name>"
```

It uses the games that `try.mjs` has already fetched, and takes about a minute for 20 of them, picked at random. Only 5 to 10 such moves turn up in those, so use `--games 60` in the background for a share. It only shows whether our search is deep enough: it compares the causes in the same way, so read some of the moves too.

## After changing the computer or the goals in Practice

```bash
node .claude/skills/try-on-real-games/check-practice.mjs "$CLAUDE_JOB_DIR/tmp/<name>"
```

It uses the games that `try.mjs` has already fetched, and answers the two questions that the user asked about the page:

- **Does the computer play like someone of its rating?** It takes moves that both players chose in rated blitz and rapid games, and compares them with what the computer (`HABITS` in `opponent.js`) would choose in the same positions at the same rating. Look at the big mistakes as well as the average: a computer that never blunders can't be beaten by the players that it's for.
- **Can the goals be reached?** It takes the positions that the page would pick from these players' lost and drawn games. `offered` is how many Stockfish reached the goal from, and the others are never shown. Then a player who plays like their rating tries each one three times, and usually takes back a big mistake, as the page suggests.

The positions, the moves and the luck are the same on every run, so run it before and after your change. Each row needs about 100 moves or tries before a difference of 10 points means anything. Many of Lichess's players only play bullet, so its rows are often too small: add players with `--more` first. The simulated player chooses moves the way the computer does, so it can't show whether the computer feels right. Only the user can say that.

It doesn't cover the three ratings: for `USUAL`, see "Practice" in `site/CLAUDE.md`.

## One game that looks wrong

```bash
node .claude/skills/try-on-real-games/explain-link.mjs "<link>"
```

It prints every sentence, and the reason, the lines and the position behind each. The link needs everything after its `#`, which is what the extension's card links to. If it's the user's own game, don't make it a fixture: find a public one with the same mistake.

## Good to know

- Chess.com's players come from the public lists of random countries, and many are beginners. Lichess's come from tournaments that have just ended, so they play more than most. Our own users' opponents are neither: `check-production` shows their ratings.
- Each site gets one request at a time. After a 429 it stops asking that site and says so. Wait a minute before `--more`.
- **The folder names real players, so it stays outside the repo**, and the script refuses one inside it. Don't put names or links to games in a pull request. A game that becomes a fixture goes into `games.json` without names, dates or its ID, like the others there.
