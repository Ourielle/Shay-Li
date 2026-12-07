// Background service worker — handles stock checking via alarms

import { getSession, dbGet, dbUpdate } from './lib/supabase.js';

const ALARM_NAME = 'stock-check';
const CHECK_INTERVAL_MINUTES = 360; // every 6 hours

// ── Alarm setup ──────────────────────────────────────────────────────────────

// Re-create the alarm on install/update *and* on browser start-up, so the
// schedule survives if Chrome ever drops it.
async function ensureAlarm() {
  const existing = await chrome.alarms.get(ALARM_NAME);
  if (!existing) chrome.alarms.create(ALARM_NAME, { periodInMinutes: CHECK_INTERVAL_MINUTES });
}
chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(ensureAlarm);

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_NAME) await checkAllItemsStock();
});

// ── Stock checking ───────────────────────────────────────────────────────────

async function checkAllItemsStock() {
  const session = await getSession();
  if (!session) return;

  try {
    const carts = await dbGet('carts', `user_id=eq.${session.user.id}&select=id`);
    if (!carts?.length) return;

    const cartIds = carts.map(c => `"${c.id}"`).join(',');
    const items = await dbGet(
      'cart_items',
      `cart_id=in.(${cartIds})&select=id,url,is_in_stock`
    );

    for (const item of items ?? []) {
      try {
        const inStock = await checkItemStock(item.url);
        await dbUpdate('cart_items', `id=eq.${item.id}`, {
          ...(inStock === null ? {} : { is_in_stock: inStock }),
          last_checked: new Date().toISOString(),
        });
      } catch (_) {
        // Skip items that fail to fetch
      }
    }
  } catch (e) {
    console.error('[Shay-Li] Stock check failed:', e);
  }
}

async function checkItemStock(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null; // blocked / gone → unknown, don't change anything
    const html = await res.text();
    return detectAvailability(html);
  } catch (_) {
    return null; // network error → unknown
  }
}

// Returns true (in stock), false (out of stock) or null (can't tell).
//
// Structured data (schema.org "availability") is trusted first. Plain-text
// phrases like "sold out" are only a fallback, because many pages contain them
// for *other* products (recommendations, size pickers, translations in JS…),
// which used to flag in-stock items as out of stock.
export function detectAvailability(html) {
  const availability = [...html.matchAll(/"availability"\s*:\s*"(?:https?:\/\/schema\.org\/)?(\w+)"/gi)]
    .map(m => m[1].toLowerCase());
  if (availability.length) {
    // The first offer is the product on the page.
    return !['outofstock', 'soldout', 'discontinued'].includes(availability[0]);
  }

  const metaAvail = html.match(/<meta[^>]+property="(?:og|product):availability"[^>]+content="([^"]+)"/i);
  if (metaAvail) return !/out\s*of\s*stock|oos|sold\s*out/i.test(metaAvail[1]);

  if (/currently unavailable/i.test(html)) return false; // Amazon
  return null;
}

// ── Open popup on floating button click ─────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'OPEN_POPUP_ADD') {
    chrome.action.openPopup?.();
  }
});
