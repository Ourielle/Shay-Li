// Central configuration — every URL / key / feature flag lives here so the
// rest of the code never hard-codes them.

// Supabase project (the "publishable"/anon key is safe to ship in client code:
// what it can read is controlled by the Row Level Security policies in
// supabase/*.sql, not by keeping the key secret).
export const SUPABASE_URL      = 'https://skyphavkdkcbkiasscrr.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_xLT1pgimxVSEytwzKiIZSw_p2R8Hzar';

// Where share/index.html is deployed (Netlify, GitHub Pages, …).
export const SHARE_PAGE_URL = 'https://effortless-tiramisu-1ea304.netlify.app/index.html';

// ── Freemium ─────────────────────────────────────────────────────────────────
// Saving items is always free. Sharing the list as a public page is the paid
// ("Pro") feature. Keep this false until supabase/003_freemium.sql has been run
// and payments are wired up — see docs/FREEMIUM.md.
export const FREEMIUM_ENABLED = false;

// Page that starts the checkout flow (Stripe Payment Link / Checkout page).
// TODO(you): replace with your real Stripe Payment Link once you create it.
export const UPGRADE_URL = 'https://buy.stripe.com/your-payment-link';
