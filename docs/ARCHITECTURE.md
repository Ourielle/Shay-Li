# Architecture

Shay-Li has three parts that never share code at runtime:

| Part | Runs where | Talks to |
|---|---|---|
| **Extension** (popup, full-list page, content script, service worker) | The user's Chrome | Supabase as the signed-in user |
| **Share page** (`share/index.html`) | Any static host (Netlify) | Supabase as an anonymous visitor |
| **Database** (`supabase/*.sql`) | Supabase (Postgres) | Nothing. It is the source of truth and enforces the rules |

```mermaid
flowchart LR
  subgraph Chrome
    CS[content.js<br/>scrapes product] -->|SCRAPE_PRODUCT reply| P[popup.js]
    P --> API[lib/cart-api.js]
    C[cart.js<br/>full list] --> API
    BG[background.js<br/>stock check / 6h] --> SB
    API --> SB[lib/supabase.js]
  end
  SB -->|REST + JWT| DB[(Supabase Postgres<br/>RLS)]
  SP[share/index.html] -->|rpc get_shared_cart&#40;token&#41;| DB
  Friend((Friend)) --> SP
```

## Data model

```
auth.users 1──1 profiles   (plan: free | pro)        ← 003_freemium.sql
     │
     1──* carts            (share_token, sharing_on)
              │
              1──* cart_items (url, title, price, currency, image_url,
                               selected_options JSONB, note, is_in_stock)
```

## Security model

- The **anon key is public by design.** Every rule lives in Postgres Row Level Security, so editing the extension code can't grant extra access.
- **Owners** can read and write only their own carts and items (`auth.uid() = user_id`).
- **Visitors** can't read the tables at all. They call `get_shared_cart(token)`, a `SECURITY DEFINER` function that returns exactly one cart, and only when the token matches and sharing is on. Before migration 002, anyone could list every shared cart and its token.
- **Plans** (`profiles.plan`) have a read-only policy for the user. Only the payment webhook, using the service-role key, can write them. See [FREEMIUM.md](FREEMIUM.md).
- User-supplied URLs go through `safeUrl()`, which allows only `http(s)`, before they reach an `href` or `src`. All text goes through `escHtml()`.

## Product detection (content.js)

Product details come from the first source that answers:

1. **JSON-LD** `@type: Product` (most stores have it, for Google Shopping)
2. **OpenGraph** `og:*` / `product:price:*` meta tags
3. **CSS selectors** for common Amazon and Shopify layouts

Selected options (size, colour) come from Shopify option groups, Amazon selection rows, `<select>` elements and ARIA radio groups.

## Stock checking (background.js)

Every 6 hours (`chrome.alarms`), each item URL is fetched and `detectAvailability()` decides:

`schema.org availability` → `og:availability` meta → Amazon's "currently unavailable" → **unknown**

An *unknown* result never changes the stored value, so a blocked request or a page that says "sold out" about a *different* product doesn't flag your item.

## Why no build step / framework

It's a small extension, and loading the folder unpacked is the whole dev loop. ES modules (`type="module"`) give the code structure without a bundler. If it grows a lot, Vite + the CRXJS plugin would be the next step.
