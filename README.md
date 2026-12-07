# Shay-Li

A Chrome extension I built because I got tired of people asking me what I want for my birthday and then buying the wrong thing anyway. The idea is simple — I browse online, I find stuff I actually want, I add it to my list, and then I send my friends/family a link so they can just... buy the right thing. No more guessing, no more gift receipts.

---

## What it does

- Adds a button to any product page so you can save it to your wishlist in one click
- Captures the exact item details — title, price, image, and whatever options you had selected (size, colour, etc.)
- Stores everything in a real database so it syncs across devices
- Lets you share a link with anyone — they see your wishlist in a nice webpage and can click straight through to buy the item
- Automatically checks every few hours if something goes out of stock and flags it
- Sort your list by newest/oldest or by price

---

## Tech stack and how it was built

The whole thing is a **Chrome Extension (Manifest V3)** — that's the current standard for Chrome extensions. No build tools, no frameworks, just vanilla JavaScript because I didn't want to overcomplicate it.

**Backend — Supabase**
I used [Supabase](https://supabase.com) as the database. It's basically a free hosted Postgres database with a REST API you can call directly from the browser. I used it for storing cart items and for the sharing logic. Row Level Security (RLS) policies on the database mean users can only see their own data, unless they've turned sharing on.

**Chrome Extension APIs used:**
- `chrome.storage.local` — for storing the login session locally
- `chrome.alarms` — to schedule the stock-checking in the background every 6 hours
- `chrome.scripting` — to inject the content script and talk to the active tab
- `chrome.tabs` — to detect what page the user is on

**Product detection (content.js)**
When the extension loads on a page, it tries a few different methods to find product info:
1. JSON-LD structured data (the `<script type="application/ld+json">` tags that most e-commerce sites include)
2. OpenGraph meta tags (`og:title`, `og:image`, `og:price:amount`)
3. CSS selector fallbacks for common patterns on sites like Amazon and Shopify

It also tries to detect whatever options the user has already selected — like if you've picked size M and the colour blue, those get saved with the item so whoever buys it gets it right.

**Share page (share/index.html)**
This is just a single HTML file that queries Supabase directly using the public anon key (which is safe — Supabase's security rules only allow read access to carts that have sharing turned on). It can be hosted anywhere static — Netlify, GitHub Pages, etc.

**Resources I referenced:**
- [Chrome Extensions documentation](https://developer.chrome.com/docs/extensions/mv3/) — for Manifest V3 APIs
- [Supabase docs](https://supabase.com/docs) — for the REST API and RLS policies
- [Schema.org Product spec](https://schema.org/Product) — for understanding JSON-LD product data
- [MDN Web Docs](https://developer.mozilla.org) — general JS reference throughout

---

## Setup

### 1. Database (Supabase)

1. Create a free account at [supabase.com](https://supabase.com) and make a new project
2. Go to **SQL Editor** in the left sidebar, paste in the contents of `supabase-schema.sql`, and click **Run**
3. Go to **Project Settings → API** and copy your **Project URL** and **anon/public key**
4. Open `lib/supabase.js` and put them in at the top:
   ```js
   export const SUPABASE_URL      = 'https://your-project.supabase.co';
   export const SUPABASE_ANON_KEY = 'your-anon-key';
   ```

### 2. Icons

Open `icons/generate-icons.html` in Chrome, click the button, and move the three downloaded PNG files into the `icons/` folder.

### 3. Load into Chrome

1. Go to `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select the `shay-li-extension` folder
4. Done — the icon shows up in the toolbar

---

## Sharing with friends

This is the main point of the whole thing.

1. Click the Shay-Li icon in your toolbar
2. Toggle **"Share my list"** on
3. Click **🔗 Copy link** and send it to whoever you want

They don't need the extension. They just open the link in their browser and see your wishlist — photos, prices, sizes, everything. Each item has a **"Buy this as a gift"** button that takes them directly to the right page on the right website so they can purchase it.

**To make the share link work you need to deploy the share page first:**

Option A — drag the `share/` folder to [netlify.com](https://netlify.com) (free, takes 30 seconds)\
Option B — push it to a GitHub repo and enable GitHub Pages

Once deployed, open `popup.js` and update this line with the URL you got:
```js
return { sharePageUrl: 'https://your-deployed-url.netlify.app' };
```

Also add your Supabase credentials to the two lines at the bottom of `share/index.html` (same URL and key as above).

---

## Using the extension day-to-day

**Adding something:**
Go to any product page, pick your size/colour/whatever, then either click the pink **"Add to Shay-Li"** button that appears in the corner of the page, or click the toolbar icon. The extension fills in the details automatically — you can edit them before saving if it got something wrong.

**Sorting your list:**
Use the dropdown in the popup to sort by newest, oldest, price low to high, or price high to low. The share page has the same sorting options so your friends can sort by price too (useful if they have a budget).

**Stock updates:**
The extension checks every 6 hours in the background. If something goes out of stock it gets flagged with a grey "Out of stock" label on both your popup and the shared page, so nobody wastes time trying to buy something unavailable.

**Removing items:**
Hit the ✕ button on any item in the popup to remove it.

---

## File overview

```
shay-li-extension/
├── manifest.json          Extension config
├── popup.html             The popup UI
├── popup.css              Styles for the popup
├── popup.js               Popup logic — auth, cart, sharing
├── content.js             Runs on every page, scrapes product info
├── background.js          Service worker for stock checking
├── lib/
│   └── supabase.js        Thin REST client for Supabase
├── share/
│   └── index.html         The public wishlist page friends visit
├── icons/
│   ├── generate-icons.html
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── supabase-schema.sql    SQL to set up the database
```
