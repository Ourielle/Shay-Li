# Contributing / dev workflow

## Run it locally
1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this folder.
2. After editing code, click the ↻ reload icon on the Shay-Li card. Then reload the shop tab if you changed `content.js`.
3. Debugging:
   - **Popup:** right-click the popup → Inspect.
   - **Service worker:** the "service worker" link on the extension card.
   - **Content script:** the page's own DevTools console.

## Branch → commit → push
```bash
git switch -c feature/edit-items     # one branch per task
# …make changes, test in Chrome…
git add -A
git commit -m "Let users edit saved items"
git push -u origin feature/edit-items
```
Then open a Pull Request on GitHub and merge it into `main`. The step-by-step guide is in [docs/GIT_GUIDE.md](docs/GIT_GUIDE.md).

## Commit messages
- Imperative, under ~60 characters: `Add search to full list`, not `added search`.
- One logical change per commit.
- If you need more detail, leave a blank line after the title and explain **why** in the body.

## Code style
- Vanilla JS, ES modules, no build step.
- DB queries go in `lib/cart-api.js`. Pure helpers go in `lib/utils.js`. Config goes in `lib/config.js`.
- Never use inline `onclick`/`onerror` in extension pages: the MV3 CSP blocks them. Use `addEventListener` instead.
- Put every user-supplied string through `escHtml()`, and every URL through `safeUrl()`.
- Any DB rule change gets a new numbered file in `supabase/`. Never edit a migration that has already been run.
- Never commit secrets: the Stripe secret key, the Supabase **service-role** key, `.env` files.
