---
name: check-everything
description: Look at every state of the website, the panels and the card at once, in every size, theme and language, and list what could be better. Use when asked whether anything could be improved, for a review of the whole site or extension, or to look for problems without naming one, and before a big release.
---

# Check everything once

The user said that every time they asked for another look, there was something new to improve, and asked for one deep check with one list (28 December 2026). So go through the whole inventory before you report anything, and say what you didn't look at.

## 1. See every state

```bash
node .claude/skills/check-everything/check.mjs "$CLAUDE_JOB_DIR/tmp/check"
```

It builds the website and the extension from this folder, brings them into every state that `website.spec.mjs` and `extension.spec.mjs` list, and takes a picture of each, in six sizes of window for the website and four for the panels, in dark and light mode, in English and Russian. `npm ci` has to have run in `site`, `insights` and `extensions/chrome`. It takes about five minutes and most of the computer, so run it in the background and nothing heavy beside it. While you're trying things, `--quick` takes only the usual sizes, in dark mode and English, `--product website` only one of the two, and `--only "A game"` only the states with that in their name.

It prints what can be measured: text that's cut off, pages that scroll sideways, buttons too small to press and errors in the page. **Most of what's worth changing isn't among those**, so open every sheet in `<folder>/sheets`, with six pictures each. Look at the picture itself in `<folder>/pictures` when a sheet is too small to judge.

A very long name that ends in an ellipsis on purpose is reported too. What else is shortened on purpose, or pressed in another way, is listed at the top of `look-closely.mjs`. A state that's missing in the inventory, such as a new page or message, goes into its spec file first. If it shows a game, add it with White and with Black.

## 2. Use it

Pictures don't show what happens in between. Go through these as a player would, on a phone, a computer and with only the keyboard, on both sites:

- **The website:** the first visit, a game from the card, a better move, trying a move, "What if", replaying mistakes, the filters, the list while it's still being read, going back, a second visit.
- **The extension:** an opponent, the end of the game, the card, the next opponent, a closed panel, each tab, signing in and refusing to.

At each step, ask:

- Does it move while someone is reading or about to press it? Does the page scroll to what just changed, and to nothing else?
- Where's the keyboard after a button goes away? What does a screen reader say when something appears by itself? Do we take a key that the site uses, such as the arrows on a board?
- Does it still work in Windows' high-contrast mode, at 200% zoom, with a mouse that stays still, and for someone who can't tell red from green?
- Is it right with Black? Until 29 December 2026, the graph and the bar beside the board painted the player's part white with either colour, so Black looked lost when winning. Black's games were in these pictures, and nobody asked.
- Would someone who comes from Chess.com or Lichess read it the same way? Open the same game there, with the board turned for Black too. What they take for granted is in "What players know from the sites" in `site/CLAUDE.md`.
- Is it true for the least usual player: one game, no games, no rating, no clock, only wins, an anonymous opponent, the longest name?

## 3. Read every word

Read every text in `site/src/text`, `_locales` and the store, in both languages, with the examples filled in: `insights/tests/__snapshots__` and `site/tests/unit/__snapshots__` have hundreds of real sentences. Look for what's untrue, unclear, said twice, or says nothing. Read the Russian as a Russian player, not as a translation.

This needs no browser, so another agent can do it at the same time. So can the website and the extension. Tell each to try its fixes, and to give the state and the size for everything that it reports.

## 4. Ask someone who wasn't there

On 29 December 2026, a strong player saw at once what our own full check had missed. These found more of the same kind, because each compares with something other than our own idea of it:

- **Readers who know nothing.** Give new agents only the pictures, with no code and no explanation, and ask what each chart says and what's going on in the game. Ask one as a beginner, one as a strong player and one as someone who's new to the website. Where two of them read something wrong, it's the picture's fault.
- **The sites' own numbers.** Take about 100 public games that Lichess has analysed, and compare its chances, blunders, endings and times with ours. Compare the panels' openings, peaks and streaks with what the profile shows. Look at each difference: most of what was wrong was in the rare endings, such as a draw by repetition or a loss on time.
- **Someone who's been here for weeks.** Give the list several hundred games, 30 or more new ones since the last visit, a tab left open overnight, and a set of puzzles finished yesterday. The usual pictures only show a first visit.

## 5. Report once

- Leave out what the user has already decided. It's in the `CLAUDE.md` files, in the pull requests, and in your memory.
- Check each finding yourself before it goes on the list, on the current `origin/main`. Drop those that a player would never notice.
- Try every change, roughly, in the code, and make one page with the `show-before-after` skill, with a `list.json` in order of importance. That way, the user can say yes to all of it at once.
- Say what you couldn't check, such as real phones and real screen readers.
