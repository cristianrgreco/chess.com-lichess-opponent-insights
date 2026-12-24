# Linking to a game

Any app or website can open a finished game on [Chess Game Insights](https://chessgameinsights.com) with a link. There's no key, sign-up or request to make first: the page gets the game from Lichess or Chess.com in the player's browser, and explains it there.

```
https://chessgameinsights.com/lichess/{id}?side={side}&ref={ref}&lang={lang}
https://chessgameinsights.com/chesscom/{id}?as={as}&ref={ref}&lang={lang}
```

For example:

- `https://chessgameinsights.com/lichess/abcd1234?side=white`
- `https://chessgameinsights.com/lichess/abcd1234?side=black&lang=ru&ref=your-app`
- `https://chessgameinsights.com/chesscom/123456789?as=somebody&ref=your-app`

## Fields

| Field  | Where | Lichess    | Chess.com | Value                                                                                                                                                                                                 |
| ------ | ----- | ---------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`   | Path  | Required   | Required  | The game's ID. On Lichess, the first 8 letters and digits after `lichess.org/`, where capitals matter. On Chess.com, the number in `chess.com/game/live/{id}` or `chess.com/game/daily/{id}`.         |
| `side` | Query | Required   | Ignored   | `white` or `black`, in lowercase: the player to explain the game to, who the page calls "you". Without it, or with anything else, the page has to guess.                                              |
| `as`   | Query | Not needed | Required  | The Chess.com username of the player to explain the game to. Capitals don't matter. Chess.com only lists games by player, so the game can't be found without it.                                      |
| `ref`  | Query | Optional   | Optional  | Your app's name, so that we know where players come from: 2 to 40 lowercase letters, digits or hyphens, but not `card` or `direct`. Anything else is ignored. It must name the app, never the player. |
| `lang` | Query | Optional   | Optional  | `en` or `ru`. Without it, or with anything else, the page uses the language that the player chose before, or their browser's.                                                                         |

Encode values as in any URL. Fields that aren't listed here are ignored or are for our own use, including everything after a `#`.

We count `ref` in our logs once a day for each browser, with the visit and no ID. Players can opt out, so your own numbers will be higher. The [privacy policy](../PRIVACY.md) says what else we count.

## Which games open

Finished games of standard chess from the usual starting position, with at least 10 moves counting both sides. When a game can't be opened, the page says why:

| The page says                         | Because                                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| This game isn’t over yet              | Lichess says that it's still being played, or it was imported without a result.                                               |
| This kind of game isn’t supported     | It's a variant, it starts from another position, or it was aborted.                                                           |
| Too short to learn from               | It has fewer than 10 moves, counting both sides.                                                                              |
| Player or game not found              | Lichess has no game with that `id`, Chess.com has no player called `as`, or `as` is missing.                                  |
| Chess.com hasn’t shared this game yet | It isn't among that player's games from the last six months they played in. A new game usually takes a few minutes to appear. |
| Too many requests                     | Lichess or Chess.com asked that player's browser to slow down. It works again after a minute.                                 |
| The site didn’t answer                | Lichess or Chess.com is down, or refuses the player's network.                                                                |

## Games from your own app

Import the game's PGN to Lichess with [its API](https://lichess.org/api#tag/games/POST/api/import), which needs no account, then link to the `id` in its answer. Imported games are public. Lichess takes 100 an hour without an account and 200 with one.

These PGN tags change what the page shows:

| Tag                    |             | Value                                                                                                                                                                                                                                                   |
| ---------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Result`               | Required    | `1-0`, `0-1` or `1/2-1/2`. With `*` or nothing, the game counts as unfinished, unless the board shows how it ended, such as checkmate.                                                                                                                  |
| `Termination`          | Recommended | How the game ended. `Normal` means checkmate if it's on the board, and otherwise a resignation or an agreed draw. `Time forfeit` means that the loser ran out of time. With `Abandoned`, Lichess counts the game as aborted and the page can't open it. |
| `White`, `Black`       | Recommended | The names that the page shows.                                                                                                                                                                                                                          |
| `WhiteElo`, `BlackElo` | Optional    | Lichess adds them to the names.                                                                                                                                                                                                                         |
| `Variant`, `FEN`       | Leave out   | Only standard chess from the usual starting position opens.                                                                                                                                                                                             |

Clocks and `TimeControl` aren't used for imported games.

```
[White "Somebody"]
[Black "Stockfish"]
[Result "1-0"]
[Termination "Normal"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
```

**Without `Termination`**, the page still explains the whole game, because Stockfish only needs the moves. It recognises checkmate from the board. For any other ending it says who won but not how: a resignation and a loss on time leave the same moves behind, so the page doesn't guess. When the final position doesn't explain the result, such as a loss from a winning position, it says that Lichess has no record of how the game ended.

## What you can rely on

- Links that follow this page keep working. New fields will be optional.
- Tests open every example here, and check the fields' values and the messages above against the website's code.
- The words, layout and explanations on the page can change at any time.

If something doesn't work, or your app needs something else, [open an issue](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/issues).
