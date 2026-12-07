# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Versions match `manifest.json`.

## [Unreleased]

### Added
- `lib/config.js`: one place for URLs, keys and feature flags.
- `lib/cart-api.js`, `lib/utils.js`: shared code for the popup and the full-list page.
- Freemium groundwork: `lib/plan.js`, upgrade hint, `supabase/003_freemium.sql` (off by default).
- Share page "locked" state for lists whose owner isn't Pro.
- Docs: architecture, freemium design, roadmap, contributing and a git guide.

### Fixed
- **Security:** shared carts and their tokens could be listed by anyone with the public key. Visitors now go through `get_shared_cart(token)` (`supabase/002_secure_share_links.sql`).
- Content script no longer registers duplicate listeners each time the popup opens.
- Stock checker no longer marks items out of stock because "sold out" appears elsewhere on the page.
- Broken product images now show a placeholder (inline `onerror` was blocked by the MV3 CSP).
- Only `http(s)` links are rendered for saved items.
- Clearer message when sign-up needs email confirmation.

## [1.0.0]
- First working version: save items, sync with Supabase, sort, stock checks, share page.
