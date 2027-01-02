# Website

Chess Game Insights, at chessgameinsights.com: it finds the turning point of the player's own finished games, and explains it. `README.md` says how each part works, so read what it says about the part you're changing. `DEPLOYING.md` says how it's hosted.

- The user decided on 21 December 2026 that nothing is gated: a change is live as soon as it's merged, because everything can be tested locally first. So test it locally before asking to merge, and offer to open it for the user with the `try-website-in-brave` skill.
- When the extension needs something new from the website, the website goes live first. The other way round, cards from older extensions keep linking here for days: see `insights/CLAUDE.md`.
- The extension keeps its own name, because it's about opponents and the website is about the player's own games. The website's name leaves out Chess.com and Lichess, but its title and description say that it works with them, because that's what people search for.

## Links from other apps

`LINKING.md` is a public contract (24 December 2026): other apps link to games in the way that it says, so those links have to keep working. `linking.test.jsx` opens every example in it, and checks its fields and messages against the code. It's in the repo rather than on the website because only developers read it (the user agreed, 24 December 2026). Leave out what comes after a `#`, because that format has to stay free to change with the extension.

- A link can't choose the language: the page takes the browser's, or the one that the player switched to in the footer. A `lang` field did until 28 December 2026, when the user had it removed. No app had asked for it, and it only lasted for one page. To test in Russian, set the browser's `locale`.
- It covers games that Chess.com or Lichess have, because Lichess already imports any PGN. A link that carries a PGN itself was discussed on 24 December 2026 and left open: ask the user before adding one, because a pasted game can't show that it's over.
- Lichess gives an imported game the status `unknownFinish` when its PGN has a winner but no `Termination`. It's finished, and its `ending` is `unknown`. The page never guesses how, because a resignation and a loss on time leave the same moves behind. When the final position doesn't explain the result, the story is `lostUnexplained`, or a headline such as `wonLevel`, and the card says that Lichess has no record of how it ended. Don't say that in the line above the headline: the user found it cramped there, and the ending rarely matters.
- A Chess.com game's ID can't show that the game isn't shared yet, so `findChesscomGame` looks through all six months. Live IDs seem to rise with time, but Chess.com numbers its games in more than one series, and tournament games were weeks ahead of the others. In one busy player's months, "higher than every ID in the newest month" was wrong for 248 of the 587 games of November on 2 December 2026. In those months the odd and the even IDs each did rise, but nothing says that they always will: tournament games moved from the odd to the even ones around 1 December. Daily games have numbers of their own.
- Chess.com's months don't end at midnight UTC: a game that ended on 1 December at 03:46 UTC is in November's. So `isSettled` waits two days before it trusts that a month is complete.
- To try the website with real imports, open `/lichess/9gFZXLl5?side=white` (no `Termination`) and `/lichess/MXt2gLLs?side=white` (`Normal`). They're the same famous game, so only the first line should differ.

## Code that the extension ships too

The extension's card uses files from `src/board`, `src/engine`, `src/game` and `src/text`, and the store's addresses in `src/config.js`.

- In those four folders, import by relative path or `@insights/`, and only from each other. In the extension's build, `@/` means the extension's own `src`. ESLint rejects the rest.
- After changing one of those files, run the extension's `npm test` and `npm run build` too, and its `longest-phrases.spec.js` if the card's text got longer. A test there also compares `tests/e2e/data/headlines.json` with the `headline_` texts.

## What it says

- When the player found the best answer to a slip, say so ("You took your chance") rather than sending them to look for it, also when theirs was as good as the best one. That title, and "was your chance", number the player's own move: with White it's one higher than the slip's. A threat has no number ("threatening Nxc6"), because it isn't tied to a turn.
- **"You played 15.Bd3." never stands alone** after the opponent's slip, because it reads as if the player had missed the chance. One of these follows (`describeAnswer`, 2 January 2027):
  - It cost less than 5 points: it "was good too".
  - It cost more but was no slip, and kept more than half of the chance: "Good, but there was better", as the card says when the same move is tried on the board. The title is then "was the turning point", because the sentence before can be about a piece that this answer didn't take.
  - Otherwise, where it left them: "which left you at 79%". A slip can still keep most of a chance, such as 32% to 92% to 79%, and the number says so without praising it. Players under 1000 get the word instead.
  - A move from the game that's tried on the board keeps the chance that it had in the game (`inTheGame` in `quiz.js`). Stockfish's second look came out a point or two away, so the card said "Nxh5 works" above "Good, but there was better".
- Every text is in `src/text/en.js` and `ru.js`: change both. The snapshots show every sentence for 62 real games, so read the changed lines.
- "Next time" has to fit the move, and not only its reason. The same reason covers a capture, a check and a quiet move, so one sentence for each reason said "look at every capture they have" about a check, and "anything you can take for free" about a trade. `src/game/advice.js` picks it, and `tests/support/advice-claims.js` says what each one claims about the move: add to it for each new sentence. `advice.test.js` checks the recorded games with it, and the `try-on-real-games` skill checks real ones.
- In a game that wasn't lost, the tip can be about any of the player's slips, so it waits for the whole analysis (`isAdviceKnown`), with "Checking the other moves…". It used to be replaced a few seconds later in 15 of 60 recorded games, once from "Nothing big to fix here". Don't guess from the chances whether a slip is still coming: they change while moves are explained, and a tip that was already shown went away again. "Was this useful?" waits with it, but once it's there it stays, because a player may be writing.
- **Another language** needs `src/text/<language>.js`, its place in `LANGUAGES` (`src/text/index.js`), a font in `src/styles/tokens.css` if Archivo doesn't have its letters, the `headline` and `why` of each example in `src/pages/examples.json`, a `chesscom-<language>.png` in the extension's `readme/`, and `scripts/store-pictures.js`.
- `puzzle-journey.test.js` plays every legal move in every puzzle of the recorded games, presses the button with the answer where it's offered, and reads the card in both languages. It also presses each button that shows a line, at every key move, and compares "You've won…" with the board. When a card gets a new state, or a button that changes what it says, add that to the walk. Tests that only play the listed answer in a few puzzles missed one that failed in production, although the recorded games had it. For tried moves it takes one in ten, because all 7,000 take two minutes: set `EVERY_FEW` to 1 for one run after changing what a try says.

## Reading in the background

The user found it scary to watch it analyse each game (21 December 2026), then asked for patterns without a click. So it reads in the background, showing its progress in a small card at the bottom of the page and on each row still to come ("Analysing…", "Waiting"), with no pause, since it stops when the tab is hidden.

- What's still to come is grey, with the light that crosses Chess.com's own loading blocks, as in the extension (the user, 31 December 2026). There was a rule against it, because a shimmer had made a minute's reading feel slow, so the card and the row states came instead. They stay, but a grey row of mistakes that stood still looked stuck, and the website's own dark wave matched nothing.
- Every `.blank` and `.button--blank` has the light by itself. Its numbers are those of `ca_shine` in the extension's `panel.css`, with Lichess's colour in light mode, so change both. It slides a band across, because moving a mask instead took 7 to 17% of a processor core while Stockfish needs it.
- The light stops when nothing more is coming, such as after a failed download (`patterns--stopped`). Otherwise it would say "wait" when the player has to act. Beside a list that can be used, it moves for more than 5 seconds, which breaks WCAG 2.2.2 if read strictly. The user knows, and it's off for players who prefer less motion.
- The card at the bottom is only for Stockfish's work. While a site is asked for new games, the little board beside its name turns, and nothing covers the list: it happens on every visit, and there's usually nothing that the player has to do about it. The board finishes its turn after the answer, because it would jump back otherwise.
- The card counts what's being read now, such as "0 of 2 new games analysed", not every game listed: a returning player would see a bar that starts nearly full. It keeps counting a game that has left the list, because the other site's games can hide older ones on a first visit, and the count would go down. The bar follows Stockfish through each game, and never goes back when the other site's games arrive.
- Saved games and their stories are shown in one update (`showSaved`, `addGames`). If the list comes first, each visit starts by saying that no game is analysed.
- A site's answer is only for the list that asked for it (`isOpen`), and older games only follow the list that they were asked for (`addOlderThan`). A short answer saved over a long list loses its games for good, because `since` never asks for them again.
- `sharesRead` is a store of its own so that Stockfish's reports, many for each game, render the bar and not the whole list.
- An answer for new games has to reach back to the newest saved one (`newestKnown`), however many games that is, up to 200. When it stopped at 30, a player who had played more since the last visit lost their older games from the list.
- The list looks for new games when the player comes back to the tab, because that's usually right after a game. The other pages don't: while the sites are asked, "Replay your mistakes" can't tell that a short set is over, and replaced its result.
- Compare games with `gameKeyOf`, and use `keyOf` only for an analysis. `keyOf` also has the result, the ending and the moves, so when a parser gives an ending a better name, saved games no longer match the same games from the site: draws were listed twice.
- **Chess.com's list of a month can be half an hour old or more**, and nothing gets a newer one: not a query, not `no-cache`, and the lists by time control answer 404 for some players (29 December 2026). So a game from a card is handed over (`handOver`), and stays apart from the site's own list (`handed`, `lateGames`). In that list it would be the newest known game, and `newestKnown` would skip those that ended before it. Lichess lists a game as soon as it ends, so nothing is handed over there (three live games, 30 December 2026).
- That copy is made when somebody first asks for the list, our own page included. So the first visit in a while is up to date. To see a late game for real, open "Your games", then finish a game within the next 20 minutes or so and open it from its card (30 December 2026).
- Only add a game whose end is known from the link's `ended`. A guess from the game's number would list an old game as today's: see "Links from other apps".
- The answer says that the extension "can" open a new game, because daily games, variants and games against bots never have a card.
- "Missing a game?" is always there for a player with a Chess.com name, beside the heading of the newest day, whichever that is: when today's games are the missing ones, there's no "Today". Only a list without days has none (`?sort=lessons`), and one of Lichess games. It used to be a line that only showed after a card was opened, so it never told the players who needed it (the user, 30 December 2026). It can't show only when a game is really missing: Chess.com's answer has a `Last-Modified`, but for some players it's days old, and that can also mean that they haven't played.
- Several tabs can be open, because each click on a card opens one, so join a list with the saved one (`withOlderSaved`), and in one transaction (`updateList`). With a wait between reading and saving, a list could also be saved again just after "Forget everything on this device".
- A row only dims, with an eye on its board, once the player has opened that game. The eye becomes a check when the game has nothing left to teach (`isAllLearned`). That's enough: don't add counts such as "2 of 5", or a filter, because they would make the list look like homework.

## What's kept of a game

`src/library/analyses.js` reads games and keeps what was found, for the game's page and the background. Don't save or show a story anywhere else, or the list and the page disagree about the same game.

- A story that isn't the whole analysis has the phase `explaining`, never `complete`: "Next game", the check in the list and the end of "Working out why…" all go by it. `analyseGame` says `complete` even for `onlyTheStory`, and older versions saved stories like that, so `analyse` and `readAnalysis` put it right.
- The game's page shows what the library has from the first frame. When the library doesn't list the game, the browser's storage is asked first, and until it answers, a few milliseconds later, the page stays empty or keeps saying that it's getting the game. "Reading your game" used to flash there, and the page jumped. A link from the extension's card brings Stockfish's answers (`cardAnswers`), and telling the story from them can take half a second on a slow computer, so the board and the line about the game stand there meanwhile.
- A story never takes the place of one that says more, on the page or in the library (`saysLess`). A game that's read again starts from one key move, so the others disappeared, and the page broke if the player had chosen one of them.
- A chosen key move can still go: the move that a card was about is in the list, but the whole analysis leaves it out if it isn't a key move. The player stays on it, and it's explained like any other move.
- A card's link has to open on its move, so a kept analysis without that move isn't shown first (`hasCardsMove`). If the move can't be read, the kept analysis is shown after all.
- If the engine fails once there's a story, the story stays (`interrupted`), without "Working out why…". After a failed download, "Couldn't download Stockfish" and "Try again" stand there instead, because two of six key moves looked like all of them. After any other failure nothing does: the only words for it say that the engine couldn't start, and it did.
- Every change in the library renders `GameView` again, and there are several as a page opens. So anything in it that plays out moves needs `useMemo`, as in `useNextInsight`: without it, a game that's already read took half a second to open on a slow phone.
- A closed tab keeps its story but not what was explained after it, nor the answers of a game without a story: it's gone before the browser's storage has opened.

## Getting Stockfish to the browser

Stockfish is 1.15 MB, by far the largest file on the website. The page downloads it once (`src/engine/stockfish-files.js`) and hands it to every worker.

- Don't let each worker download it, as Stockfish.js does on its own. Safari then downloads it once for each worker, all at the same time, and Firefox gets slower too.
- `stockfish-worker.js` answers Stockfish.js's own `fetch` with that file, because Stockfish.js has no other way in that works here. It would also take a `blob:` address after a `#`, but that needs `blob:` in the policy's `connect-src`. A worker obeys the policy that came with its own file, not the page's, and browsers keep that policy as long as they keep the file: a day. So the engine would have stopped for everyone who had been here the day before. If a worker ever does need a change to the policy, give its file a new address in the same change.
- Stockfish's address is only in `stockfish-address.js`. The worker gets it when the website and the extension are built (`define` in both `vite.config.js` files). It can't import it, because Vite's dev server gives a classic worker its imports as they are, and Stockfish.js needs a classic worker. Don't send it in a message either: CodeQL reports a script address that comes from one.
- The script comes first and the large file after it, both with a low `priority`. When the large file was asked for with the page, a slow line showed the pieces up to seven seconds late, and the font too in Firefox.
- It starts as soon as it's certain to be needed: with a game that a site is asked for, and with a player's first games, but then only if the page itself arrived quickly (`isConnectionFast`). On a slow line it would hold back the list. One site without a saved list doesn't make them the first games: with a mistyped name for one site, visits downloaded it with nothing to read.
- A failed download is forgotten, so that whatever asks next tries again.
- When one game in the background fails, the others have to be stopped too (`controller.abort`). A stopped worker never answers, so their rows would say "Analysing…" until the page was loaded again.

What the player sees of it (the user chose this on 27 December 2026):

- "Downloading Stockfish" and the megabytes so far take the place of "Move 1 of 20", and of the count in the list's card, until it has arrived. The bar counts the whole wait, with the download as much as reading one game: half of it on the game's page, one part of 31 for a list of 30 games. So a percentage beside it would disagree with it, and a bar for the download alone would start again from nothing when the reading begins (`useWholeWait`).
- The megabytes are of the unpacked file, and so is `WASM_BYTES`, because that's all the browser tells the page.
- The first 0.3 seconds aren't mentioned (`SHOWN_AFTER_MS`), or it would flash on every visit that has the file already. The row stays empty until then, because no move is being read.
- Only a page that waits for it mentions it (`needsStockfish`). An example doesn't, although the list may be downloading it at that moment. A kept story stays as it is while Stockfish downloads.
- Everything that was waiting for a failed download gets that same `DownloadError` (`failure` in `browser-engine.js`), and not "stopped": a second move asked about in the meantime said that the browser was too old.
- A failed download is a `DownloadError`, and offers "Try again" wherever the player waited for it: instead of a game, under the key moves so far, after a move that it should have judged, and after a button such as "What if" (`useAsking`). Anything else is `problem_engine`, "This browser may be too old", without a button. The list goes on by itself once another page has downloaded it.
- Only `isReady` may render the list, and not each number, as with `sharesRead`. A screen reader hears that it's downloading, and not the numbers.

## While a game is read

The first read takes about a second, and checking the key moves takes up to five more, longest in close games. The user saw the bar full and wondered what was still going on (24 December 2026), so the bar only fills when the story is ready. The first read gets 20% of it, as on the extension's card (`shareRead`): with 70%, it raced ahead and then crawled. The story waits a quarter of a second for the bar to fill (`useFillingBar`), because it looked cut off otherwise (27 December 2026).

- One plain row says what it's doing: "Looking 10 moves ahead" on the left and "10.12M positions" on the right. The user found two lines a waste of space (27 December 2026), so the title names the move ("Reading move 26"), as on the extension's card. The row has to fit on a 360px phone, which is why its text is small and Russian says only «10 ходов вперёд»: «Считаем на 10 ходов вперёд» wraps on most phones. The user found sentences about why it was doing it too long and corny.
- What moves is Stockfish's own progress: the counter and the bar follow the `nodes` that it reports, and the board shows the move being checked. Don't add a decorative animation, because it would keep going if the engine were stuck. `useGliding` only smooths the way to the last number reported. The counter is one running total, because the user preferred it to one that started again at each step. It has no total, such as "3.81M of 7.27M", on the website or the extension's card: only the most it could be is known, so it would look finished twice and then end at about 75%. The user saw both and left it out (27 December 2026).
- There can't be a "move 2 of 4": whether another move needs checking is only known once the last one is done. So each round takes most of what's left of the bar (`insights/src/progress.js`). Within a round, the deepest search counts for little, because most games never need it: when it counted in full, a typical bar raced to the middle and then hardly moved.
- The marks under the chart are the moves being checked, in teal, and those it has finished with, in grey. They're what it's working on, not findings: don't say that one of them stands out, because deeper searches can change that several times before the story.
- `MOVES_AHEAD` in `insights/src/progress.js` is half the depth that Stockfish typically reached with each number of `NODES`, in 72 positions from recorded games. Measure it again when `NODES` or the engine changes.

## The games page

- Without a username, `/games` goes to the home page, which explains the website, asks for one and has the examples. The user preferred that to a second form on the games page (27 December 2026).
- The mistakes are always in one row, which goes on to the side when they don't fit. Under each other they filled a phone's screen, so pressing one filtered a list that the player couldn't see, and a second row in narrow windows made the list jump.
- On phones, a game's arrow stands at the end of its last line, in the row's own margin. Beside the title, it cut titles short, and with room of its own it made most rows a line taller.
- **Nothing above the list may change its height while games are read**, because the list then jumps just as the player reaches for a game. The user saw it (30 December 2026), and it moved in 89 of 126 visits, by up to 299px. So the row of mistakes is grey from the start (`BlankCards`). Grey or not, it's as tall as the longest title and tip need in the narrowest card, in any font and text size, because an unseen card with all of them stands behind the first one (`RoomForTheTallest`). Check a change with `find-jumps.mjs` in the `review-change` skill, because the browser tests only have a few players and widths.
- **A kind of mistake has a title of one line and a tip of two at most**, in the narrowest card: 280px in English and 320px in Russian, whose fonts differ. In windows under 352px, Russian cards are as wide as the window, and the widest fonts still take a third line. A longer one makes the row taller for everyone, whichever mistakes they have. `layout.spec.js` measures them all, Russian in Verdana.
- A grey part says nothing that isn't known yet. The heading once said "in 10 losses" while nothing had been read, and high contrast showed it again, because it makes see-through text visible (`blanks.css`). Selecting the page did too, hence `user-select: none`. A grey row that scrolls also needs `inert`, or Chrome stops there with the keyboard.
- "1 to look at again" takes the place of "in 8 losses" in narrow windows. On a line of its own, it pushed the list down when it came, and the cards moved under the finger when another mistake was pressed.
- "Replay your mistakes" is always beside their heading. Until 31 December 2026 it stood alone above the filters for players with fewer than three losses, and the user asked why it moved. It's grey until there's a mistake to replay, so that nobody presses it only to wait (the user's idea), and until the cards are there. For a day it came as soon as the first mistake was found, and the user asked which mistakes it would replay: two readers who were new to it couldn't tell either. Without cards to wait for, such as for a player with only draws or after a failed download, it comes with the first mistake. Once it's there it stays for that site and speed (`offeredFor`), even if the cards turn grey for a first loss that has just arrived: it took the press and the focus with it. With nothing to replay, its place stays empty for that visit.
- The cards show from the first loss. If a mistake happened twice, only those that did are listed, and otherwise each one with "1 game": with three losses, half of the players have none that repeats (146 lost games of 16 players, 30 December 2026).
- The list still moves when its games replace the grey one, before there's a game to press; when the player chooses a site or speed without a loss; when a player with only wins comes back with a first loss or draw; when a player without losses has a drawn game to look at again, in the narrowest windows; when Stockfish can't start in this browser; when the second site's games bring another filter on a first visit; and on phones with text at 200%, when a page that's loaded again gets its font, because "Your games" then takes a second line.
- The number beside a filter is how many games would be listed after pressing it, or how many are listed if it's on (`choicesOf`). A chosen mistake counts too, or "Lost 13" stands above a list of four.

### Compared with your level

Up to two cards can stand before the mistakes, and say what happens to the player more often than to others: "Behind on the clock", "Lost on time", "Worse after the opening", "Wins let go" and "Rushed mistakes" (`src/library/level.js`, agreed with the user on 1 January 2027).

- **Two bars, "You" and "Average", each with its number.** The average was a mark on the player's own bar at first, with "Usually: 5 of 10" in bold under it. The user didn't like the look of that, and the mark needed explaining. A tooltip would hide the number, and a tap on a phone already filters the list.
- **A card only shows if luck alone would do that in fewer than 1 in 20 players,** over at least ten games. Never show one that's ordinary, or better than usual: the user asked why it would always be there.
- The two about the clock need only the moves, so they're there with the list. The others need Stockfish, and **wait until every game of the chosen site and speed is read** (`useComparisons`). Lost games are read first, so after 25 of 30, "Wins let go" said 12 of 23, and the card was gone one game later. That would have happened to one in six players with 30 games, and to most with 60. While older or new games are read, the last complete count stays.
- **A card that comes once the mistakes are there goes after them,** because in front of them it would push away what the player is reaching for. The heading stays as it was too. On the next visit, the card comes first and the heading goes with it. A card that was in front keeps its place, and late ones stay in the order in which they came. On phones, "Your play" has room for the second line of "Your mistakes in 24 losses", because Lichess's games can change one into the other, and the list jumped by 19px. Without any loss there's no row for a late card to join, so it waits for the next visit: it pushed the whole list down by 149px.
- Each counts games, never moves, so that pressing it lists as many games as it says. So "Rushed mistakes" is about the worst mistake of each game.
- At move 20, one of the two players is behind, and after the opening, one of them is worse, so the usual is half. Only a gap of at least 5% of the starting time counts, and only chances up to 40% or from 60%.
- "Lost on time" has a table for each time control (`USUALLY_LOST_ON_TIME`), from about 1,250 games and 43 players in each of Chess.com's, and fewer on Lichess. By speed alone, a player of 60+0 was compared with 60+1, where a quarter fewer games are lost on time. A control that isn't in it doesn't count. It hardly changes with the rating.
- "Wins let go" and "Rushed mistakes" change with the rating and the time, so they have a formula for each site (`LET_GO`, `RUSHED`), fitted to 15,571 games of 225 players on Lichess, and to 903 games of 112 on Chess.com. With Lichess's formula, Chess.com's players would rush 22% of their worst mistakes instead of 31%. An average has to come from what the site itself reads: Lichess's own evaluations reach 85% in more games than ours, which made its average for "Wins let go" 33% instead of 30%.
- A mistake isn't rushed with under a tenth of the time left, because then the clock was the reason, and "Behind on the clock" says so. Bullet doesn't count either: everything is fast there.
- Games without clocks don't count for the clock, nor those in which the player went berserk, which halves their time.
- Of 225 Lichess players, half had at least one of the five in their last 30 games, and one in seven would by luck alone. What was found was still true in 8 or 9 of 10 players' other games (1 January 2027). Try a new one with more than 200 players: with 13, "Wins let go" looked like luck.

## The home page

The examples follow the width of their column, not of the window, because the column is narrower in a small computer window than on a large phone. There the two small games go under each other, but the big board stays beside its words: with everything under each other, "Show my games" was off the screen. Only on phones does the big board go above its words.

Russian text uses each system's own font, and the widest are about 15% wider than a Mac's. So measure Russian in Verdana too, which is on every Mac, or CI's Linux finds what's cut off only after a push.

## The card's height

The card is as tall as its text. It used to keep room for two lines, so that its main button stayed in place from one key move to the next, but the user found the empty line wasteful on every card (27 December 2026). Instead, the main button also takes clicks up to 10px above and below itself (`.button--main::before` in `Card.css`), because it moves by one line at most in nearly every step. A button under it takes the lower half of the gap between them, or a tap just above "Show a better move" opens the next puzzle. In the recorded games, a mouse that stays still then hits it every time, and without it misses in two of three steps.

## Beside the board

The user found this column cluttered (28 December 2026), so everything under the card follows these rules:

- What can be pressed is a row of one card, and nothing else is in it. Key moves that were boxes of their own, with "Opening" and "Clock" between them, gave the column three left edges.
- Each section has one chart at most, and its labels stand beside it. A sentence, a chart and a caption for each fact made three charts in a row look like seven parts.
- The moves are folded, because they took about a third of the column. On a phone, they kept the next game 700 to 1,550px further down.
- The heading is "Time spent", not "Clock": "You 1:31" under "Clock" reads as the time left, which is what stands beside the board.
- A button that folds a section is right beside its heading. At the end of the line, it was up to 490px away.
- `GameFrame.css` places each part with `order`, because the board stands between them on a phone. A part after the title without one goes under the card. Before that was the default, it went above the title: the replay page's "Next time" was there from the start, and the tests only checked that it was visible.

## What it says about every move

Stepping through the game explains each slip, not only the key moves (the user, 1 January 2027). Chess.com does that for paying players.

- **It only speaks when there's something to say.** Every move had a verdict at first, and four AI agents, judging as players from 800 to 2300, all called "was good" and "was fine" noise. So a move that cost under 10 points has only its name, unless it met a real threat, and from 10 it's a slip with its reason (`verdictOf`). "12.Bd3 was a little better" stood on moves that cost 5 to 9, and was noise too. A move in a lost position has no verdict either, because there's nothing left to lose.
- The verdict goes by the same chances as the graph, and the deeper look at one move only adds the reason. So `analyseGame` looks again at every swing that could be a slip (`settleSwings`) before it's `complete`. Without that, 43 of 206 slips turned into something milder when the player opened them.
- The next two moves are explained ahead (`usePlayedMoves`), so that they're there when the player steps on. If Stockfish can't be downloaded for one, the card offers "Try again".
- Stepping onto the opponent's slip talks about that move (`isStepped`). Chosen from the list, the same row is about the player's answer.
- "Only 2 in 10 players at your level avoid this mistake" stands with "Next time" on the game's first card, and at the end of the text on the other key moves. It can come a moment after the rest. So "Next time" may still change for 3 seconds after it first shows, and then stays (`useSettled`), and a key move keeps what it said when it was opened, also when a card's link opened it (`keepSentence`): `openingView` is worked out again on every render until the player chooses something.

## Since you replayed it

`src/library/since-replayed.js` looks back at the mistakes that the player has replayed. "Not the first time" means that this game turned on the same kind of mistake again.

- It's a fact about two games, so never say that replaying helped or didn't.
- Only a mistake whose better move the player found before this game ended counts (`at` in `practised`). "Skip" and "Show me" are kept as `shown`, and that isn't replaying it. Entries from before 1 January 2027 have only the day.
- Only the player's own games count (`isOwnGame`): a linked game can be somebody else's.
- "You saw it this time", for a threat that was met or a chance that was taken, was built and dropped the same day. The moves that it praised were often forced or obvious, and it compared two games that only shared a word.

## Trying a move

The board takes any move at any point of the game, for both sides, and Stockfish answers it ("What if?", agreed with the user on 31 December 2026). Since 1 January 2027 there's one way to try a move, on a game's page and while replaying mistakes (`useTries`, `what-if.js`). Before, a wrong move in "Try it yourself" had a card with other words, other buttons and another percentage than the same move played straight on the board, and the user asked why.

- **Where a better move is known, the card says whether this one is as good** ("Qxa7+ isn't best"), and everywhere else what it does ("What if 1.e4?"). The position decides that (`questionAt`), not the button or the key move that's chosen, and a slip that isn't a key move counts too, once it's explained: the first move tried there waits for that (`findLate`), or the card depended on how fast the player was. "Try it yourself" only hides what was played and asks the question. When it went by the chosen key move, half of the player's mistakes got one card for someone who came from the start of the game and another for someone who stepped back from the end. `describeTry` writes the card for both pages, so never add something for only one of them. Only "Skip" is the replay page's own, and "Show the move" after the moves that follow, because it has no way back. `trying-moves.test.jsx` plays the same moves with and without the button.
- Two key moves can lead to one position: the opponent's slip, and the player's own right after it. Both ask the player's own question (`quizOf`), so that it gets one card. A key move's question goes before one about another slip (`questionAt`). Until Stockfish has explained the player's own, the opponent's has to do, so that one also knows the move from the game when it cost more than 10 points (`replyQuiz`). Without that, a player who was quick heard that the mistake was good.
- The chance before a move is the one that the story has for it (`quiz.top`), not a new one, or the two ways disagree by a percent. So is the chance after the move from the game (`quiz.after`), which is never called good: "Be3 is good, but there's better. You're at 33%. Be3 left you at 32%" compared a move with itself. Nor is a move that's worse than it, unless it's within 10 points of the best: with 95% to lose, 77% was good and the game's 84% wasn't.
- A wrong move's card says what's wrong with that move, and never names or hints at the better one. Reasons about another move, such as "there was something better", aren't told at all: the card names the opponent's best answer instead (`isAboutTheTry`). "Show the move" gives the answer to those who want it, and not "Show me": beside "See what follows", that didn't say what it shows.
- "Helps, but there's better" compares the move with the one from the game, so the card says where that one left them, first and also once the line has played. Without it, "helps" stood beside a red "92% to 44%". Players under 1000 only see it when the word changes too: "helps" said nothing when both were "losing".
- **Nothing plays by itself after a move.** The best answer is an arrow and a name, and "See what follows" plays it. The user asked about autoplay, and it was tried: once the answer had been played, the same drag was another move, worth 14% or 90% depending on when it was made. So a win over several moves waits too, with "Find move 2 of 3", and has no "See what follows" until it's played out: that gave the rest of the puzzle away, and the button for the next move was gone.
- "See what follows" stays when it's pressed, and plays the line again. When it went away, "Skip" took its place, and nothing moves for the first second, so a second press skipped the puzzle.
- **There's no "Take it back".** The player makes another move from there, or presses the step button. A piece of the side that has just moved takes that move back first (`findRetry`), as on the page's first position, which is after the player's own mistake.
- **While another piece is picked up, the card keeps the last answer** (`toldOf`), because it's what the player is comparing with, and letting go brings its board back. So what a button on the card does has to start from `toldOf(view)`, never from `view`: "Find move 2 of 2" broke the page otherwise. That answer only lasts while the piece is in hand, and `withAnswers` sees to it for every view. Don't clear it where a view is changed: views are saved inside others, one of those places was always forgotten, and the card of a move that the player had replaced came back. `random-tries.test.js` plays at random and checks this after each step: add to `whatThePlayerCanDo` whatever else changes the view.
- There's one way back, on the card, named after where the page was ("Back to 14.Nb5"). It leads to exactly what the page showed there (`home`), not to the slip that the question was about: that gave the better move away to someone who had only tried something. It comes with the answer and not while it says "Checking…", because the buttons would change places under the finger. Nothing stands between the step buttons: the user found a text there less nice.
- The arrow is the answer that the card names, never a better move for the player. It's blue on both boards, because red and green mean bad and good for the player here.
- "You can also play any move on the board" shows on the card until the first time that the player does, and never again in that browser. Answering "Try it yourself" doesn't count, because that isn't any move. The board points to it with `aria-describedby` only while it shows, because a screen reader also reads a hidden description.
- Picking up a piece that has just moved puts it back, so the keyboard's focus goes with it, and back when it's let go (`goTo` in `Board.jsx`).
- **A finger has to tap a piece before it can drag it** (`canScroll` in `Board.jsx`). On a phone the board fills most of the screen, so a finger that scrolls the page nearly always starts on a piece, and it played moves. The browser keeps the scrolling (`touch-action: pan-y`), and the picked square then takes the whole gesture. A mouse drags at once, and so does a finger while the page asks for a move.
- **A tap acts on `click`, not when the finger lifts.** The page scrolls to show the answer, and with reduced motion it does so at once, so the click that followed pressed the step button that had come under the finger, and the move was gone.
- A second press on the square that a piece has just gone to does nothing for half a second. By the rule above, a double click took the move back.
- Each tried move keeps its own answer, apart from the view (`useView`), and every render puts the two together (`withAnswers`). So an answer goes to its move, wherever the player is by then. As part of the view, it could get lost: each press saves the view that was on the screen, without an answer that has just arrived, and the card then said "Checking…" for good. Don't keep anything in the view that arrives by itself.
- A try is a question, not a mistake that was made, so two reasons have words of their own (`whatIf_…`).
- When Stockfish would have played the same move, the card says that, not that it's the best one: a deeper search may prefer another, and "Show a better move" then shows it.
- The board is named after the move that it shows, in a line and a try too. Take that name from `pathOf` and `stepOf`, or it stays on the move before them.

## "Was this useful?"

- Each key move and the story keep a form of their own, which is only hidden while the player looks at something else (`asked` in `GameView`), so that a note they're writing is still there when they come back. Leaving the page loses it.
- There's no note under the text box about what's sent. The user had it removed on 31 December 2026: the privacy page says it.
- A note after "Yes" is a second report about the same answer, so it has `isAddedNote` and isn't counted. An answer after "Change" counts as a new one.

## Replaying mistakes

- Link to `/practice` only with `PracticeLink`: it starts a new set when the last one is finished. A plain link opened on the last set's result, and "Replay your mistakes" seemed to do nothing. A set that isn't finished goes on, but only on the same day.
- A set is made of the lost and drawn games of the chosen site and speed (`gamesReplayed`). With Blitz chosen, the button used to open mistakes from rapid games. The result and the ending aren't passed on, because the cards only count losses, whatever is chosen there.
- Another choice starts another set. So under a game of a set that isn't finished, the button goes on with that set (`replayedWith`). Otherwise it follows the list's site and speed, or takes every game when those have all been read and have nothing left for today (`mayHaveWaiting`). A tab opened with Cmd-click has neither the list's choice nor the set, as with "All your games" and "Next game" there.
- A set is finished when its result has been shown (`summedUp`), not only after five: with one speed chosen, most sets are shorter, and the button opened the old result again.
- When the chosen games have nothing left for today but others do, the last page says so, and offers those. "That's all for today" wasn't true there, and its only button led back to the same list. It also offers them while they're still being read, and keeps the offer (`Ending`), because a button that comes or goes there moves "All your games".
- The board promotes to a queen, and to a knight only when that mates and a queen doesn't (`playableMoves`). So `quizOf` leaves out the other puzzles that need another piece. `openingView` makes its mate puzzle without `quizOf`, so a mate puzzle always has to have an answer that the board can play.

## Phones

The board is above the card, and both rarely fit. Whatever changes the board from further down calls `showBoard` (`useShowBoard.js`), which scrolls no further than it takes to see the whole board: the card's buttons, the key moves, the list of moves, both charts and the replay page's buttons. Give it to anything new that changes the board, or the player presses something and sees nothing happen. If something appears above the card at the same time, call it from an effect: the browser keeps the card where it was by scrolling, which once pushed the board 40px off the top. Showing the card instead, as on a computer, scrolled the board away, and the better move was then played where nobody saw it. From 360x640 up, that leaves room for all of the text and at least the top of the main button, in both languages. Buttons that stay at the bottom of the screen were tried and covered the text.

On a phone held sideways, from 600px wide, the board and the card stand side by side as on a computer, with the board as tall as the screen allows (`GameFrame.css`). A sideways screen too narrow for that shows the card rather than the end of the board (`fitsAboveCard`).

- On the first screen of the games page, a player has to see a game. So the title and the form share a line, and the filters have no labels above them: the first option of each says what it filters. Only English is tested for this, because Russian uses each device's own font (`system-ui`), and CI's is much wider than a phone's.
- Titles of games wrap to two lines rather than being cut. A phone cuts about a third of them otherwise, in Russian more.

## What players know from the sites

Players come from Chess.com and Lichess, and read a chart or a symbol the way it works there. White is white and Black is black: never use the two colours for "you" and "them". A strong player had to tell us that the graph and the bar did (29 December 2026).

When you add or change a chart, a bar or a symbol, open the same game on both sites, with the board turned for Black too, and add what you find here:

- **The bar beside the board** turns with the board on both, so Black's part is black, and at the bottom for a player with Black (Chess.com's analysis page and Lichess's `renderGauge`).
- **The graph** fills White's part white and Black's black on Lichess, with White always at the top (`ui/chart/src/acpl.ts`). Ours has the same colours, but the player is always at the bottom, so that up means good for you: it's called "Your chances". Chess.com's graph is only in its Game Review, which needs an account, so it wasn't checked.
- **The small graph in the list of games** is one line without White's and Black's colours. Neither site has one. With the two colours, a won game with Black looked like a lost one with White in the next row, and someone new to it misread two of five. With the line, two others read all five.
- **The time spent on each move** is light for White and dark for Black on both (`.time-white` and `.time-black` on Chess.com, `ui/chart/src/movetime.ts` on Lichess), as here.
- **A marked square** is filled with one colour on Chess.com, under the piece and up to its edges: yellow for the last move, and red, orange, blue or green for the player's own marks. Lichess fills the last move's squares too, draws the player's marks as circles and arrows, and shows a move that's pointed at with a pale blue arrow (`ui/analyse/src/autoShape.ts`). Neither has a frame around a square, and one that we tried looked wrong to the user at once. So `POINTED` is a blue fill, because red and green already mean bad and good here. Its blue stood out on every board that we tried, Lichess's three blue ones among them, also for someone who can't tell red from green.
- **The pieces that a player is ahead by** are one grey for both on Lichess, as here. Chess.com shows captured pieces in their own colours.

`both-sides.test.jsx` checks each place that shows a game with White and with Black. Add a new one to it.

## The board and its buttons

- When the board takes moves, it says so: "Your turn" on the card, and words on the board that fade after two seconds. It has no frame, because the user didn't like a teal one. A move is marked with a check or a cross as well as a colour.
- **The ringed check and cross (`Mark`) are only for the board,** where they sit on a piece's square. In cards and lists, a good move has a bare check in the line style of the other icons (`Sign`), and a slip has nothing, because its heading says so. Two discs in one card drew more attention than the words (the user asked whether they fit, 1 January 2027). Only an answer to a puzzle has a cross there too. When no words say that the move was good, the check has a label for screen readers.
- Surfaces are neutral greys. Teal is only for what to press, good moves and where you are: the user found it tiring when everything was tinted.
- Arrows are each site's own, in colour and shape (`ARROWS` in `src/board/colours.js`), because players are used to them. They were read from Chess.com's board and Lichess's chessground on 21 December 2026. The user didn't like an outline or a shadow around them.
- The arrow for a missed chance can start from an empty square, when the better move was with the piece that moved. The square is marked as part of the move played, so both moves can be seen at once. The user chose this on 25 December 2026 over going back to the board before the move, which also moves the clock and the chart, and loses the move played. The extension's card does the same.
- Don't copy either site's pieces: Chess.com's aren't free to use, and many of Lichess's forbid commercial use.
- The pieces' drawings come inside the script (`pictureOf`), so a board never shows without them. As files of their own, they were only found once the page had rendered, and checked again every day, which left boards empty for half a second on a slow line. The extension's card uses the same ones.
- "Show a better move" is the main button, and "Try it yourself" comes second: the user pointed out that players who knew the better move would have played it.
- Don't give a second kind of button a grey fill. "Try it yourself" had one, and it stood out less from the card (1.23:1) than the thin border of "Back to the game" (1.33:1), so the ranks were upside down. In light mode it also looked disabled. The user chose the three ranks in `README.md` on 28 December 2026. The border is `--mute`, about 3:1.
- Buttons that go back say where to ("Back to 13.Qa4"), and there's only ever one. On the card, "Back to the game" is only for the whole game's story, in a game without a turning point: it used to name the key move as well, so pressing it twice went to two places. A key move's card has no button back to the turning point, because the user found "See the turning point" confusing: the game opens on it, and its row in the list goes back to it.
- Move names in buttons light up their square on hover, like those in sentences.
- Whatever says that there's a better move has to offer it right there. A puzzle's "Nd2 is good, but there's better" had no way to see it, and the user noticed (29 December 2026).
- After a player's own try, compare with that try, not with the move from the game: "They were threatening Qxb1+, and 21.Qa5 didn't stop it" says nothing about the Nd2 that they just played, which may well have stopped it. So `describeLine` only keeps a reason that's about the better move itself.
- A line that plays on ends with another move marked. So the text names the better move rather than saying that it's on the board, and players who prefer less motion get the better move itself (`startLine`), with the step buttons for the rest.
- A better move has to stand up to the obvious objection. The site shows its line until the captures are over, so it never stops in the middle of an exchange or before a sacrifice pays off, and offers "What if" for the most tempting capture against it (`findObjection`). The user asked for both.

## Text that changes

Browser translators and some extensions swap the page's text nodes for their own elements. React then fails when it removes such a text, or puts something before it, and the whole page becomes "Something went wrong". When it changes the text instead, the player keeps seeing the old one.

So give text an element of its own when it changes, comes or goes, or when something can appear before it, unless it's the only thing in its parent. A `Fragment` isn't an element. `translated-page.test.jsx` swaps the text with `translatePage` and then uses the page: add to it when you build a new part that updates.

## Older browsers

**Old browsers mustn't hold us back** (the user, 28 December 2026). Chrome 109 is supported because it's cheap to: it had 1.43% of the world's desktop browsing in November 2026 (StatCounter), Lichess supports Chrome from 100, and the store still gives it our extension. So add a fallback when it's a few lines or a small polyfill. If a feature would need more, or would have to be built differently for everyone, don't: let it look plainer there, or propose dropping those versions, as the `review-usage` skill describes.

The website is meant to work from Chrome 109, the last one for Windows 7 and 8, Firefox 115 and Safari 16.4. The build only translates syntax, so an API that those lack leaves the page blank or broken. Two checks find most new parts of JavaScript itself, and many of the browser's. ESLint knows which browsers have what (`browserSupport` in `insights/eslint.shared.js`), and the unit tests of code for the browser run without what came after Chrome 109 (`tests/older-browser.js` in the extension), here and there.

- **Neither check sees a new method of an element or the document,** such as `showPopover()` or `startViewTransition()`, a new value for an older API, or any `chrome.*` API. ESLint can't tell `map.values().map()` or `URLSearchParams.size` from older code either. So look up what you add, and try it in Chromium 109. When a part of JavaScript gets through, add it to the list that the tests delete.
- ESLint also rejects an API that the code only uses after checking for it, and in the extension one that Chrome has but Safari doesn't. Those belong in `supportedFeatures`. That loosens a rule, so ask the user first.

Styles can disappear too. Chrome 109 and 110 have no `color-mix`, and one with a `var()` in it makes the whole colour transparent, which took the background off the main button. `mixed-colours.test.js` finds those. The website's colours are all its own, so give a new shade its own token in `tokens.css` rather than mixing it. The build adds prefixes such as `-webkit-mask`, which Chrome needs up to 119, but only in style files: a mask set from a component left plain squares. So pass its picture as a custom property (`--picture` in `PlayerRow`).

To try an older version, run the browser tests in it, as the extension's `tests/e2e/CLAUDE.md` says. Then look at each page beside today's Chrome, because those tests don't see any of this.

If something is missing there, use something older or import it from core-js in `src/polyfills.js`, one module at a time: detecting them automatically (`@vitejs/plugin-legacy`) added 49 KB, against 6 KB for the three we need.

## Browsers that block all cookies

They also refuse `localStorage`, IndexedDB and `navigator.locks`, by throwing. So `browser-storage.js` keeps what it can't save until the page is loaded again, and the games are read without the lock that keeps two tabs apart. Nothing is counted in them (`isKept`), or in one with full storage, because each page would look like a new visitor. Before the first two, "Show my games" did nothing and the list said that the engine couldn't start. `blockStorage` in the unit tests refuses storage in the same way, but only a browser shows what else gets refused. To try it, write `{"profile":{"default_content_setting_values":{"cookies":2}}}` to `Default/Preferences` in an empty folder, and open that with Playwright's `launchPersistentContext` and `channel: "chromium"`. The headless shell that the tests use ignores it.

## Keyboards and screen readers

- **A button that goes away when it's pressed needs `PassingButton`,** such as "Try again" or "Replay more". Otherwise the browser forgets where the keyboard was, and the next Tab starts at the top of the page. It gives the focus to `main` (`useReturnFocus`). If something better takes the button's place, such as a form or an answer, focus that instead (`focusOnArrival`).
- The card focuses its title when the pressed button goes away (`Card.jsx`). It used to be the first button, and pressing Enter twice then skipped the answer and opened the next puzzle.
- Press each new button twice, by keyboard, mouse and finger, and press another one while Stockfish is still answering. Four rules in `Card.jsx` cover that for every button on the card, so don't handle it in one action:
  - The second half of a double press does nothing (`double-press.js`), because the first may have moved another button there: a double click on "Show a better move" also pressed "Back to 21.Nd2", and a double tap on "Skip" skipped a puzzle that the player never saw. The browser counts double clicks itself, in `event.detail`. Firefox and WebKit don't count taps, so those go by their time and place, remembered outside the card because the next puzzle has a card of its own. Don't time a mouse that presses the same button again, because players choose the speed of their double click.
  - **"Skip" and "Show the move" do nothing for a second after another button at the same place** (`FOR_GOOD`), with a mouse or a finger, because nothing takes them back. Slow second presses, about 0.9 s after the first, hit "Skip" where "Show the move" had been, on some widths and in some languages only. The other buttons don't wait: someone who goes through the key moves alternates between "Next: move 21" and "Show a better move" faster than that. Browser tests do too, so wait before those two (`afterASecond`).
  - Any press drops a question that's still being answered, or that failed (`onPress`, `forget` in `useAsking`). Otherwise the answer replaces what the player chose since.
  - A button needs its action as its `key`, or React keeps the pressed one, with the focus, for what's shown next: pressing Enter twice on "Back to 21.Nd2" also went back from there, and the try was gone.
- To disable a button that has the focus, use `aria-disabled` and ignore the press, because `disabled` loses the focus too.
- Every page calls `usePageTitle`. It sets the tab's title, and `OpenPage` in `App.jsx` says it aloud, because going to another page here loads nothing that a screen reader would notice.
- On a board, the piece picked with the keyboard is marked, and has to stay visible under the ring of the square that has the focus. That ring is white and dark blue, because one colour can't stand out from both kinds of square on every board.
- `Hint` explains something in a word or two that opens its text when it's pointed at, tapped or pressed. It closes with Escape, a press that ends elsewhere, or when the focus goes on. With the mouse, it opens and closes at once: a wait of 200 ms, and of 500 ms to close, felt like lag to the user (30 December 2026). That needs these to stay as they are:
  - **The text opens upwards.** Below the label, it covered the first game: a mouse that was only passing opened it, and its click was swallowed. On a phone, it was below the screen. It opens downwards only where there's no room above when it opens, near the top of the window, and with no games, where it would cover the title and the usernames.
  - **The text and its arrow follow the label, not its row** (`pointAt`): where the label wraps, as in Russian on phones, the arrow pointed at the day instead, and at 490 to 580px, between the widths that the tests had, it stood apart from its box. It's placed again on every render, but its side is chosen only once: chosen again, it jumped over the first game when the player had scrolled while games were read. The user asked for the arrow, and why it isn't on the left: there, it hid more of the filters, reached the heading's record below 1200px, and phones have no room (30 December 2026).
  - **Until it's pressed open, clicks go through the text,** and it stays while the mouse is anywhere around the label and the text (`isAround`). It has to stay, for people who zoom in and follow the text with the mouse (WCAG 1.4.13), and a mouse that's only passing keeps its click.
  - **`onPointerMove` opens it, not `onPointerEnter`,** because Chromium makes one of those up when the page moves under a still pointer: with a pen, the text opened again right after it was closed. Closing it keeps it closed until the pointer has left and come back.

## Styles

- A component's styles sit beside it, and it imports them last. Shared ones are in `src/styles`.
- They must not depend on the order in which files load. To override something, use a more specific selector.
- Some classes are used outside their own component, such as `.game-row` in `PracticePage` and `.pattern` in `HomePage`. Search for them before deleting or renaming one, in `tests/e2e` too: the unit tests pass without noticing.
- `container-type` also restarts CSS counters inside its element: on the cards of "How the two work together", it numbered every step 1. Put it on something inside or around what's counted.
- Look at every change in light and dark mode, because most mistakes only show in one of the two. `contrast.spec.js` measures the text in both, but not shapes, such as a white bar on a white page.
- `b`, headings and links take `--ink` from `base.css`, not their parent's colour. On something that's dark in both modes, such as the words on the board, set theirs too, or they're black on black in light mode.
- `--white-side` and `--black-side` are White's and Black's parts of the chances. In dark mode, `--black-side` is lighter than the page on purpose: when it was darker, a player with Black took their own part for empty background, and White's for the graph. Any lighter, and no line can be seen on both parts. `both-sides.test.jsx` measures all of these colours, because most have little to spare.
- In Windows' high-contrast mode, the browser replaces every background colour, so the board had no squares. `.board` turns that off (`forced-color-adjust: none`). Use it for any other part whose colours are its meaning. Playwright's own browser shows normal colours there, so look in the installed Chrome: `channel: "chrome"` and `newContext({ forcedColors: "active" })`.
- For an empty bar, use `--field`. For the part of the graph that isn't known yet, use `--background-dark`, because `--field` looks like Black's part.
- To give a filled shape an edge, use `outline` with a negative offset: what's inside covers an inset `box-shadow`. It covers the outline too if it's positioned, which left White's part of the bar without an edge on the light page.

## Browser tests

`README.md` says how they replay Stockfish's answers.

- `npx playwright test` tests whatever is in `dist`, however old, and only `npm run test:e2e` builds first. So run `npx vite build` before each run of a few tests: two checks of a fix once passed on the build of the evening before.
- Each worktree's tests have a port of their own (`portOf` in `playwright.config.js`). With one port for all, two sessions that tested at the same time could get each other's build, and the results said nothing about the change.
- A tap while the page is still moving from a swipe only stops it, in Chrome on Linux and on phones, and gives no `click`. So a test has to wait until the page is still before it taps the board (`comesToRest`). On a Mac it passes without.
- While a game is being read, the page has a board and an `h2` of its own. Wait with `isExplained` before measuring or reading those.
- The row under the bar changes by itself until Stockfish has downloaded, even with `holdEngine`. Wait for "Move 1 of 20" before measuring or changing it. A fast computer hides this, and CI doesn't: slow the processor down (`Emulation.setCPUThrottlingRate`) to see it.
- CI tries a failed test once more, so a green `Website browser tests` can hide a flaky one. Look for `flaky` in its log.
- To look up real players, use the installed Chrome with a window (`channel: "chrome"`, `headless: false`). Lichess answers 404 to headless browsers and plain `curl` when they ask for a player's games, as if the player didn't exist, and Chess.com refuses headless browsers.

- When you add a page, or a state with colours of its own, call `isReadable` on it in `contrast.spec.js`. It also fails for text that axe-core can't measure: fix the test so that it can, or add to `UNMEASURABLE` only placeholders, the player's own board colours and see-through cards. A check that skips text in silence missed black words on a black background.

## The privacy page

- "Forget everything on this device" asks once more, because it can't be undone. "Cancel" gets the focus, so that pressing Enter twice deletes nothing.
- What we receive is a list, one fact each (`RECEIVED`). As one block, it was 29 lines on a phone. Add to it when what's sent changes.
- A browser that's never counted, because it saves nothing or sends Global Privacy Control, gets the reason instead of "Don't count my visits" (the user, 28 December 2026). In a browser that saves nothing, the button came back after each reload, as if the choice had been ignored. Say "isn't counted", not that we receive nothing: an answer to "Was this useful?" is still sent.

## Counting what's used

The website counts visits, ratings in bands of 200, which parts get used, cards opened, analysis times, errors, and answers to "Was this useful?", through `receiveReport` in `server/`. The user decided not to release without this.

- **Count what the player did, not how the page got there.** A puzzle is one `startTry` while its page is open (`progress` in `useTries`), however often the player goes back to it. When it followed the view, going back with the card's button counted as giving up and starting again, and going back with the step button didn't.
- **Judge a try by its own answer** (`unjudged` in `useTries`), not by what the card shows then: a player who plays on before the answer has still found the move, and replaying mistakes recorded it as shown.
- **Measure a wait until its answer is on the screen** (`useAnswerTime`), and report it when the player leaves first. It follows what the card shows (in a layout effect, or a move that's dropped right then counts as leaving), not when Stockfish was done, so a card that never gets its answer shows up as a long wait.
- What a player sees without pressing anything counts once it's been there for a second (`useCountOnce`), or a game that's scrubbed through would count every slip on the way. For a part further down the page, use `useSeen`, or `useSeenOnce` if the part comes and goes while the page is open: it counted again each time.
- To count something new: its name in `USES`, the query in `usage.sh`, what it says in the `review-usage` skill, and the privacy texts if it's a new kind of thing. "Knowing how a change does" in the root `CLAUDE.md` says what has to be counted.
- **Our own checks of the live website don't count.** A browser that a program controls sends nothing (`navigator.webdriver` in `sendReport`), so a Playwright script with a new profile has nothing to remember: a third of them forgot to block the reports. So use one of those for the live website, and not the Playwright MCP's browser (`mcp__playwright__*`), which hides that it's controlled. Claude in Chrome, the built-in browser and one started without Playwright don't say it either, so press "Don't count my visits" on `/privacy` there first. Brave sends Global Privacy Control, so its visits aren't counted. Neither of those two stops an answer to "Was this useful?", so don't give one on the live website. A test that reads the reports has to turn `navigator.webdriver` off, as `receiveReports` does, or it gets none.
- There's no ID in any of it, on purpose. `readDevice` describes the device roughly, for debugging: it goes with visits, analyses, errors and problems, and never with ratings or feedback, which say something about the player. Keep it rough, such as cores up to 8, and never send the whole user agent.
- A failed download of Stockfish isn't in the counts, because the privacy texts don't mention it. It's among the errors as `DownloadError`, which they do. `problem_engine` is only for browsers that can't run it.
- When something goes wrong for a player, send what's needed to find out why. `reportProblem` is for a site that gave no games, and `reportError` for our own code. Call it wherever an error is caught and the player sees that something failed. The list and the puzzles only wrote theirs to the console, so nobody knew when the engine took too long to start.
- **An error in our own code sends the user an email** (`chess-analytics-website-failing`, `api/DEPLOYING.md`), and then no other for at least a day, so a false alarm hides the next real error. These are kept apart:
  - What nobody caught is only reported when its stack has a frame from our `/assets/`. Other extensions, Safari's masked ones included, and mail scanners fail on our page too.
  - An `AbortError` isn't reported. An engine throws it when it was stopped, because the player left.
  - A `DownloadError` or a `CannotRunError` is logged and sends no email, because it's the visitor's line or device. The exception is `answered 4…`: our server refused Stockfish, for everyone.
  - A worker's `error` event needs `preventDefault()`, or the window reports it a second time.
- `usage/listen.js` comes right after the polyfills, so that an error while the rest of the script loads is reported too. It leaves the page blank.
- Counting starts before the page renders, so an error in `startCounting` leaves the page blank.
- An example sends no analysis report: its answers come with the website, so it would look like a very fast analysis.
- An analysis sends one report, when it ends or when the player leaves, and one more if they come back to it in the same tab (`reportReturnTo`): only then does the page know that they hadn't given up. What they left is in `sessionStorage`, because loading the page again counts as coming back too. Reports sent as the page goes away do arrive, but Playwright's `route` never sees them, and its pages never hide. `leave-page.mjs` in the `review-change` skill shows what's sent in each case.
- All 10 free metrics are taken, so anything new belongs in the logs.
- The extension itself reports nothing, so nobody sees a card that never appeared. The card's link says whether Stockfish had read the game (`&card=`), the extension's version (`&version=`) and, if it fell back to facts, why (`&why=`). The website counts these when a player opens the link. They're in the logs. Links from older releases have only `&card=`.
