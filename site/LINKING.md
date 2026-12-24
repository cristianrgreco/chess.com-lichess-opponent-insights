# Linking to a game

Any app or website can open a finished game on [Chess Game Insights](https://chessgameinsights.com) with a plain link. There's no key or sign-up, and nothing to call first: the page reads the game in the player's browser and explains it there.

| Game on   | Link                                                        |
| --------- | ----------------------------------------------------------- |
| Lichess   | `https://chessgameinsights.com/lichess/{id}?side={side}`    |
| Chess.com | `https://chessgameinsights.com/chesscom/{id}?as={username}` |

| Part         |          | What it is                                                                                            |
| ------------ | -------- | ----------------------------------------------------------------------------------------------------- |
| `{id}`       | Required | The game's ID, from its own address: `lichess.org/{id}` (8 characters) or `chess.com/game/live/{id}`. |
| `{side}`     | Required | `white` or `black`: the side to explain the game to.                                                  |
| `{username}` | Required | The Chess.com player to explain the game to. Chess.com only lists games by player.                    |
| `lang`       | Optional | `&lang=en` or `&lang=ru`. Without it, the page uses the browser's language.                           |

For example:

- `https://chessgameinsights.com/lichess/abcd1234?side=white`
- `https://chessgameinsights.com/lichess/abcd1234?side=black&lang=ru`
- `https://chessgameinsights.com/chesscom/123456789?as=somebody`

## Which games open

- Finished games of standard chess, from the usual starting position. Games still being played never open.
- On Chess.com, games from the last six months that the player played in. A new game can take a while to appear.

## Games from your own app

Import the game's PGN to Lichess with [its API](https://lichess.org/api#tag/games/POST/api/import), then link to the `id` in its answer. Imported games are public on Lichess, which takes 100 an hour without an account.

- `Result` is needed: `1-0`, `0-1` or `1/2-1/2`. Without it, the game counts as unfinished.
- `Termination` is worth adding, because the page can then say how the game ended: `Normal` for checkmate or resignation, and `Time forfeit` for a loss on time. Without it, the page recognises checkmate, and otherwise only says who won.
- `White` and `Black` are the names that the page shows.

```
[White "Somebody"]
[Black "Stockfish"]
[Result "1-0"]
[Termination "Normal"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0
```

## What you can rely on

Links like these will keep working, and tests check every example on this page. Anything else in our addresses, such as what comes after a `#`, is for our own use and can change without notice.

If something doesn't work, or your app needs something else, [open an issue](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/issues).
