# Setting up the GitHub repository

These settings belong to the whole repository. The environments, variables and secrets that only one package needs are in its own docs: [the API](../api/DEPLOYING.md#setting-up-aws-from-scratch), which also covers the website's, and [the extension](../extensions/chrome/RELEASING.md#recreating-it).

Run the commands from the root of the repository. They need the [GitHub CLI](https://cli.github.com), signed in as an admin of the repository.

1. **Merge only by squashing**, and delete branches once they're merged:

   ```bash
   gh repo edit --enable-squash-merge --enable-merge-commit=false --enable-rebase-merge=false --delete-branch-on-merge --allow-update-branch
   ```

2. **Turn on the security checks**: Dependabot's alerts and fixes, secret scanning, and code scanning.

   ```bash
   gh api -X PUT "repos/{owner}/{repo}/vulnerability-alerts"
   gh api -X PUT "repos/{owner}/{repo}/automated-security-fixes"
   gh repo edit --enable-secret-scanning --enable-secret-scanning-push-protection
   gh api -X PATCH "repos/{owner}/{repo}/code-scanning/default-setup" -f state=configured
   ```

3. **Add the Lichess token for the live tests.** Create a [personal access token](https://lichess.org/account/oauth/token) without any scopes, then paste it when this asks:

   ```bash
   gh secret set LICHESS_PAT
   ```

   It worked if `gh workflow run live.yml` starts a run that passes.

4. **Protect `main`** with the rules in [`main-ruleset.json`](main-ruleset.json):

   ```bash
   gh api -X POST "repos/{owner}/{repo}/rulesets" --input .github/main-ruleset.json
   ```

   See [the rules on `main`](#the-rules-on-main) for what they do and how to check them.

5. **Describe the repository**, with a link to the website, whose home page introduces the extension too:

   ```bash
   gh repo edit \
     --description "Know your opponent before a Chess.com or Lichess game, and find its turning point after. A Chrome extension and a free website." \
     --homepage "https://chessgameinsights.com" \
     --add-topic chess,lichess,chess-com,chess-analysis,stockfish,chrome-extension
   ```

   It worked if **About**, on the repository's page, shows all three.

6. **Add the picture that links to the repository show**: under **Settings → General → Social preview**, upload [`hero.png`](../extensions/chrome/readme/hero.png). GitHub has no command for it.

7. **Turn on the Sponsor button**, which reads [`FUNDING.yml`](FUNDING.yml) from `main`:

   ```bash
   gh api graphql -F id="$(gh repo view --json id --jq .id)" -f query='mutation($id: ID!) { updateRepository(input: { repositoryId: $id, hasSponsorshipsEnabled: true }) { repository { hasSponsorshipsEnabled } } }'
   ```

   It worked if **Sponsor** shows at the top of the repository's page.

## The rules on `main`

Changes need a pull request, the checks listed in the file have to pass, and the branch has to be up to date with `main`, because two pull requests can each pass and still break each other. Nobody can delete `main` or force-push to it. Admins can bypass the rules, but only when merging a pull request.

A merge queue would update the branches by itself, but GitHub only offers one to repositories that belong to an organization (checked December 2026).

To change the rules, edit `main-ruleset.json` in a pull request, then apply it:

```bash
ruleset=$(gh api "repos/{owner}/{repo}/rulesets" --jq '.[] | select(.name == "main") | .id')
gh api -X PUT "repos/{owner}/{repo}/rulesets/$ruleset" --input .github/main-ruleset.json
```

This shows the checks that `main` really requires, to compare with the file:

```bash
gh api "repos/{owner}/{repo}/rules/branches/main" --jq '.[] | select(.type == "required_status_checks") | .parameters'
```
