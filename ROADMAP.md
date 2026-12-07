# Roadmap

## ✅ Done
- One-click save from any store (JSON-LD / OpenGraph / selector scraping)
- Selected options (size/colour) captured with each item
- Supabase sync, sorting, stock checks every 6h
- Public share page for friends & family
- Secure share links (`get_shared_cart` RPC, migration 002)
- Freemium groundwork: plans table, Pro-only sharing, upgrade UI (behind a flag)

## 🛠️ Open tasks: mine to build

Each task is small enough for one commit. Search the code for `TODO(you)` to find the exact spots.

### 1. More currencies in price detection · *easy*
**Where:** `content.js` → the `TODO(you)` next to the `₪` check.
Add `¥ → JPY`, `CA$ → CAD`, `A$ → AUD`. Check the longer symbols **before** plain `$`, or `CA$` becomes USD.
**Test:** open a Canadian or Australian store page, then open the popup and check the currency.
**Commit message idea:** `Detect JPY, CAD and AUD prices`

### 2. Edit a saved item · *medium*
**Where:** `lib/cart-api.js` (add `updateItem`), `popup.js` → `buildItemCard`.
Add an ✎ button next to ✕. Clicking it reopens the add modal, pre-filled with that item. Saving calls `updateItem(id, { title, price, currency, note })` instead of `addItem`.
**Hint:** keep an `editingId` variable. When it's set, the save handler updates instead of inserting.
**Commit message idea:** `Let users edit saved items`

### 3. Search box on the full-list page · *easy–medium*
**Where:** `cart.html` toolbar + `cart.js` → `render()`.
Add an `<input type="search">`, store the text in a variable, and filter `items` by title/site before sorting.
**Commit message idea:** `Add search to the full wishlist page`

### 4. "I'm buying this" reservations on the share page · *harder*
Stops two friends from buying the same gift.
- New column `reserved_at TIMESTAMPTZ` on `cart_items` (write migration `004_reservations.sql`)
- A `SECURITY DEFINER` function `reserve_item(p_token, p_item_id)` that checks the token matches the item's cart, like `get_shared_cart` does
- A button in `share/index.html` → `buildCard`, plus a "Reserved 🎁" badge
- Bonus: hide reservations from the owner so the surprise stays a surprise
**Commit message idea:** `Let gift-givers reserve items on the share page`

### 5. Stripe payments for Pro · *project*
Follow the checklist in [docs/FREEMIUM.md](docs/FREEMIUM.md). Use test mode only until everything works.

## 💡 Ideas backlog
- Multiple lists (birthday / wedding / baby) as a Pro feature
- Price-drop alerts (the stock checker already fetches each page)
- Hebrew / RTL UI
- Publish to the Chrome Web Store
