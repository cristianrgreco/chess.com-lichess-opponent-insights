---
name: try-extension-in-brave
description: Open the user's Brave with the extension built from the current code, in a separate profile that stays signed in. Use when the user wants to try, see or play with a change to the extension themselves, or asks to launch or relaunch Brave with it.
---

# Try the extension in Brave

This opens a second Brave next to the user's everyday one, with this branch's build and without the store version. It has its own profile, so the user signs in to the sites and to the extension once, and can then play real games with every later build. It's for macOS with Brave installed.

To check a change yourself, use the `check-real-sites` skill instead. This window is for the user: don't click, sign in or play in it.

## Open it

1. Make the change, and run `npm run lint` and `npm test` in `extensions/chrome`.
2. From `extensions/chrome`, with Node 26, run this in the background:

   ```bash
   npm run try:brave
   ```

   It builds the extension and opens Chess.com and Lichess. To open other pages, name them: `npm run try:brave -- https://lichess.org/tv`.

3. Tell the user that the window is open, which change to look for and where. The first time, also tell them to sign in to the sites, and to the extension on Lichess. Later, ask them to check that they're still signed in: signed out, Lichess shows nothing of the extension on their games, and Chess.com shows the panel without the card. For the card, give them a game with moves, because an aborted one never has it. After a change to how the extension reads the page, ask for a whole game and the start of the next one, in each mode that the change touches, and list what should show at each step.

The command runs until Brave quits. On a Mac, closing the window isn't enough: the user quits it with Cmd+Q while it's in front.

## Open it again after another change

A running Brave ignores a new build, so the script stops with "The test Brave is still open" instead of opening it. Quitting it interrupts any game in it, so ask the user first, unless they've just told you to relaunch it. Then stop the background task you started, which quits Brave, or have the user quit it if another session opened it. Run the command again.

## Good to know

- Everything is in `~/.chess-analytics-brave`. The build is copied there because Chrome derives an unpacked extension's ID from its path: one fixed path keeps the extension's sign-in across branches and worktrees. Each copy gets a new version and a new name for its background script. Without both, Brave keeps the previous build's script, and the new panel gets no answers from it. Store updates don't have this problem. The profile holds the user's sign-ins, so don't read it, copy it or delete it without asking.
- The extension calls the deployed API and its card links to the deployed website, so a change in `api/` or `site/` doesn't show there until it's merged. To try a change in `site/`, use `try-website-in-brave`, which also says how to make the card open that website.
- Don't run it with another `HOME`. Brave then can't find the login keychain, and macOS shows a "Keychain Not Found" dialog. If the user sees one, tell them to click Cancel, not "Reset To Defaults".
- It can't work with Chrome, which has ignored `--load-extension` since version 137. Tried in December 2026: Brave 156 loads the extension, Chrome 159 doesn't. If Brave stops too, the user can load `~/.chess-analytics-brave/extension` once with "Load unpacked" in that profile.
