# Git guide for Shay-Li

## Who did what?

Git tracks two separate things:

| | What it is | What GitHub shows |
|---|---|---|
| **Author** | The name and email set in `git config` | The name next to each commit, and a green square on the contribution graph |
| **Push** | Whoever uploaded the commits to the server | Not shown next to commits |

- Every commit in this repo uses the `Ourielle-Aviram` identity, so they all count toward that profile.
- The tasks in [ROADMAP.md](../ROADMAP.md) are good next commits to write on your own.
- Pushing goes through your GitHub account (`gh`), so nobody can tell who ran `git push`. The author line is what matters.

> ⚠️ **Private repo:** contributions to a private repo only appear on your profile if you go to your GitHub profile → **Contribution settings** → and turn on **Private contributions**. Other people then see *how much* you worked, but no details and no code.

---

## Your first push (commits are already waiting)

Open a terminal:

```bash
cd ~/Desktop/"Shay Li"/shay-li-extension
git status          # which branch you're on and what changed
git log --oneline   # the commits; anything not on origin/main isn't uploaded yet
git push            # uploads everything to GitHub
```

Then open https://github.com/Ourielle/Shay-Li to see the files and commits.

---

## The everyday workflow, for each new task

```bash
# 1. Get up to date
git switch main
git pull

# 2. Create a branch for the task
git switch -c feature/currencies

# 3. Work: edit code, reload in chrome://extensions, test

# 4. See what changed
git status
git diff

# 5. Save a commit
git add -A
git commit -m "Detect JPY, CAD and AUD prices"

# 6. Upload
git push -u origin feature/currencies
```

**7. Pull Request:** GitHub shows a green **Compare & pull request** button. Click it, write two lines about what you did, then click **Merge**. It looks professional on your profile and keeps the feature's whole history in one place.

**8. Back to main:**
```bash
git switch main
git pull
git branch -d feature/currencies
```

---

## Handy commands

| I want to… | Command |
|---|---|
| Undo uncommitted changes to a file | `git restore file.js` |
| Unstage a file after `git add` | `git restore --staged file.js` |
| Fix the last commit message (only before pushing!) | `git commit --amend` |
| See what changed in a specific commit | `git show <hash>` |
| See the history as a graph | `git log --oneline --graph --all` |

## Golden rules
1. **Small commits are good commits.** One change per commit, with an imperative message (`Add…`, `Fix…`).
2. **Never commit secrets:** not the Stripe secret key, not the Supabase service-role key, not `.env` files. (The Supabase publishable/anon key is fine, since it's public by design.)
3. **Test before you push:** reload the extension in Chrome and check that it works.
4. **Keep a steady rhythm:** even one small commit every few days shows the project is alive.
