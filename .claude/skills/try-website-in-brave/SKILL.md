---
name: try-website-in-brave
description: Open the user's Brave with the website built from the current code, next to the released version if they want to compare. Use when the user wants to try, see or click through a change to the website themselves, asks to run the site locally, or asks for a local link to it.
---

# Try the website in Brave

This builds the website from the worktree and opens it in a second Brave, next to the user's everyday one. It's the real build, with the live site's security policy, and it sends no usage reports. It's for macOS with Brave installed.

This window is for the user, so don't click in it. To check a change yourself, use Playwright. To compare how something looks, use `show-before-after`.

## Open it

`npm ci` has to have run in `site` and `insights`. From the top of the worktree, with Node 26, run this in the background:

```bash
node .claude/skills/try-website-in-brave/try.mjs --with-main /games
```

- Name the pages to open, as paths. Without any, it opens the home page.
- `--with-main` opens the same pages from `origin/main` too, and the address says which is which.
- `--first-visit` starts with an empty profile, as a new visitor would. Otherwise the profile is kept, with the user's name and games in it.

Then tell the user that it's open, with its full address, which change to look for and where, and what else to try. If it's a page, say how to get there from the home page. On a first visit, the links at the top only show once a username is entered.

**Another session may have a window open too.** If the script says that a port is taken, tell the user that there are two windows, and that yours is the one with your address. The user once looked for a new page in another branch's window, because both were called `this-branch.localhost`. So the address now has the worktree's name. Only the kept profile on port 5190 is still `this-branch`, whatever the branch, because the browser keeps the user's analysed games by address.

After another change, stop your background task, which quits that Brave, and run it again. Ask first if they may be in the middle of something. If it says that Brave is still open and it isn't yours to stop, have the user quit it with Cmd+Q.

## Good to know

- **Analysed games are saved in the browser.** After a change in `insights/`, a game that was already opened shows its old result until `ANALYSIS_VERSION` in `site/src/storage/saved.js` goes up. Use `--first-visit`, or a game that they haven't opened yet.
- The two versions keep separate data, because their addresses differ. The user enters their name once in each.
- It asks the real Chess.com and Lichess for games, so any public username works. Only a person's browser gets them: in a headless one, or with `curl`, Lichess answers 404 for every player's games (`NoCrawlers` in its code), and Chess.com's answer has no CORS header. That's neither an outage nor our bug, and not something to get around. So a journey on a real account needs the user, or recorded games.
- To try the extension's card with this website, start this first, and then build the extension with its address: `VITE_SITE_URL=<the address that this printed> npm run try:brave` in `extensions/chrome`, as `try-extension-in-brave` describes.
- The kept profile is `~/.chess-analytics-brave/website-profile`. Don't read it, copy it or delete it without asking.
