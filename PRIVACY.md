# Privacy policy

*Last updated: 1 January 2027*

This policy covers the [Chess.com/Lichess Opponent Insights](https://chromewebstore.google.com/detail/lichess-opponent-informat/ldopalelffalhfdpfnljnepkglbocdgg) Chrome extension, the API behind it, and our website, [Chess Game Insights](https://chessgameinsights.com).

The extension shows how your opponent plays, based on their public games, and explains your own game once it's over. It uses data only for that and to keep it working and improve it. It has no ads, and we never sell data.

## What the extension sends to our API

When you start a game, open a game between players on Chess.com, or open one of your finished games on Lichess, the extension reads the page and sends our API:

- the site: Chess.com or Lichess
- the username and colour of your opponent, or of the player at the top of the board
- the game's speed, such as blitz
- on Lichess, the access token you get by connecting your account

It doesn't send your own username, your moves or the position on the board. It reads your username from the Chess.com or Lichess page you're signed in to, only to tell you from your opponent and your games from other people's.

## After your game

Once your game is over, or when you open one of your finished games again, the extension reads its moves and clocks, and when it ended, from the page on Chess.com and from Lichess's public game export on Lichess. Stockfish analyses the game on your own computer. None of this goes to our API.

The card it shows links to our website. The link has the site and the game's number, which our website's server receives when you click it. The rest comes after a `#`, a part of the address that browsers don't send: the moves and clocks, when the game ended, both usernames and ratings, your board's colours, and what Stockfish found in the game. Nothing opens until you click it.

## What our API does with it

The API asks Chess.com or Lichess for your opponent's public games and ratings, works out the insights and sends them back. It has no database.

Its logs keep each lookup for 14 days: the site, your opponent's username and colour, the game's speed, your opponent's rating to within 200 points, how long it took and any errors. We use them to fix problems and to see what speeds and levels the extension is used at. They don't say who looked the opponent up.

The API also counts lookups and errors on each site, and measures how long they take. These totals contain no usernames and are kept for 15 months.

The Lichess token is passed on to Lichess and never logged or stored by the API. As with any web request, your IP address and browser version reach the server. We don't log them.

## What stays in your browser

Chrome's extension storage keeps:

- your Lichess access token, so you don't have to connect every time
- how you left our panel, so it looks the same next time: whether it was open, and which of its own views was showing, such as Results or Openings. This is never about your browser's tabs or the pages you visit
- the last ten cards about your finished games, so that opening a game again shows its card at once. A card has what its link has: the game's number, its moves and clocks, when it ended, both usernames and ratings, and what Stockfish found in it. They're only kept in memory, until you close the browser
- the two colours of your board, and the address of its picture on the site, so that the card's board has them at once. They're only kept in memory too
- the numbers of your first five finished games, to count each one once, after which it shows a link to rate it, and whether you've closed that. We never receive either, or know whether you clicked

If you have Chrome sync turned on, Chrome may copy the token, the panel's last view and what it keeps for the rating link to your other devices through your Google account. Removing the extension clears its storage in your browser.

Connecting your account happens on Lichess's own page. The extension tells Lichess your username there, asks for no access beyond your public data, and never sees your password. You can withdraw its access in your Lichess account's security settings.

## The website

[Chess Game Insights](https://chessgameinsights.com) reads finished games in your browser. It gets them from Chess.com and Lichess, or from the link on the extension's card. If you haven't given a username for that site, it takes yours from the link, to show your other games too.

It sends our website's server:

- once a day, that a browser visited: whether it's new or how many weeks ago it first came, whether it's the first visit that week or month, the website or app that linked to ours, its language, and whether the extension opened our website before
- once a day for each site, your rating to within 200 points and your game's speed
- a request for the file that says how players at your level choose their moves, which shows your level to within 100 points
- how often parts of the website are used, such as "Show a better move", and how often that browser had already used them that day
- a count when you open it from the card, with the extension's version and whether Stockfish had read that game. If it hadn't, also why: it was stopped, took too long or failed
- how long analysing a game took and how long until its main explanation showed, or that it failed, how many moves the game had, and, if you came from the extension's card, whether Stockfish had read the game there and its answers came with the link
- if you leave or switch tabs before the analysis ends: how long it had run, whether you went to another of our pages, and, when you come back, how long you were away. To know that you came back, your browser remembers which game you left and when, until you close the tab
- when you try a move on the board: how long Stockfish took to answer it, how long you waited if you went on first, or that it couldn't answer, and whether Stockfish was already downloaded
- errors in our own code: the message, where in the code it happened, the kind of page, its language, and whether it left the page blank
- when we can't get your games: which site it was, and its answer, such as "403"
- if you answer "Was this useful?": your answer, the reasons you pick, your note, the explanation and its language, and the move and position it's about

The visits, times, errors and failed lookups come with a rough description of your device, so that we can find what's broken or slow on devices like it: the browser's name and version, the system, such as Windows, the processor's cores and the memory in GB, each up to 8, whether it's a phone, and whether a program controls the browser. We never send it with your rating or your answers.

Nothing we receive has an ID that says which of it came from the same person. It never includes your username, your opponent's username or the game's address. A position from a public game could in theory be looked up, so an answer isn't completely anonymous. It's kept for a year, and totals for 15 months. To keep a browser out of the counts, press "Don't count my visits" on the website's [privacy page](https://chessgameinsights.com/privacy), or turn on Global Privacy Control in your browser. A browser that doesn't let our website save anything isn't counted either.

Your usernames, results, which games and moves you've looked at, whether you've tried a move on the board, and the dates of your first and last visit stay in your browser's storage. The website has no cookies and no third-party trackers.

## Who else receives data

- **Chess.com and Lichess** receive the lookups described above, under their own privacy policies.
- **Amazon Web Services** hosts our API, our website and their logs in London, and delivers the website from servers in North America, Europe and nearby. It receives your IP address, browser version and the address of each page, including a game's number, and your Chess.com username if another app's link has it. We don't log these requests. For 60 days it shows us totals for the website, such as the most requested addresses, countries and browsers.
- **Google** runs the Chrome Web Store, and gives us statistics about the extension's users and its store page, such as countries, languages and screen sizes. They're totals that don't identify anyone.

Nobody else receives data from us, unless the law requires it.

## Chrome Web Store user data policy

Our use of information received from Google APIs, and of all user data, complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Changes and questions

We update this page when what we do with data changes. Its [history](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/commits/main/PRIVACY.md) shows every change. If you have a question, [open an issue](https://github.com/cristianrgreco/chess.com-lichess-opponent-insights/issues). Issues are public, so leave out anything private.
