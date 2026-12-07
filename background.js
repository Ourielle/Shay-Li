// Background service worker — handles stock checking via alarms

import { getSession, dbGet, dbUpdate } from './lib/supabase.js';

const ALARM_NAME = 'stock-check';
const CHECK_INTERVAL_MINUTES = 360; // every 6 hours

// ── Alarm setup ──────────────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: CHECK_INTERVAL_MINUTES });
});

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
        if (inStock !== item.is_in_stock) {
          await dbUpdate('cart_items', `id=eq.${item.id}`, {
            is_in_stock: inStock,
            last_checked: new Date().toISOString(),
          });
        }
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
    const html = await res.text();

    // Out-of-stock indicators
    const outOfStockPatterns = [
      /"availability"\s*:\s*"https?:\/\/schema\.org\/OutOfStock"/i,
      /out[\s-]?of[\s-]?stock/i,
      /sold[\s-]?out/i,
      /currently unavailable/i,
      /"OutOfStock"/i,
    ];
    const inStockPatterns = [
      /"availability"\s*:\s*"https?:\/\/schema\.org\/InStock"/i,
      /"InStock"/i,
    ];

    for (const p of outOfStockPatterns) {
      if (p.test(html)) return false;
    }
    for (const p of inStockPatterns) {
      if (p.test(html)) return true;
    }
    // Default: assume in stock if no signal found
    return true;
  } catch (_) {
    return true; // Network error → don't flip to out-of-stock
  }
}

// ── Open popup on floating button click ─────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'OPEN_POPUP_ADD') {
    chrome.action.openPopup?.();
  }
});
