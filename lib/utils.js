// Small pure helpers shared by the popup and the full-list page.

const CURRENCY_SYMBOLS = { USD: '$', EUR: '€', GBP: '£', ILS: '₪', JPY: '¥', CAD: 'CA$', AUD: 'A$' };

export function formatPrice(price, currency = 'USD') {
  const sym = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${sym}${parseFloat(price).toFixed(currency === 'JPY' ? 0 : 2)}`;
}

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Only allow http(s) links — blocks `javascript:` / `data:` URLs from ever
// ending up in an href or src.
export function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '#';
  } catch {
    return '#';
  }
}

export function relativeDate(iso) {
  const days = Math.floor((Date.now() - new Date(iso)) / 86_400_000);
  if (days <= 0)  return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7)   return `${days} days ago`;
  if (days < 30)  return `${Math.floor(days / 7)} weeks ago`;
  return new Date(iso).toLocaleDateString();
}

export function sortItems(arr, order) {
  const copy = [...arr];
  switch (order) {
    case 'oldest':     return copy.sort((a, b) => new Date(a.added_at) - new Date(b.added_at));
    case 'price-asc':  return copy.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    case 'price-desc': return copy.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    default:           return copy.sort((a, b) => new Date(b.added_at) - new Date(a.added_at));
  }
}

// Extension pages forbid inline handlers (onerror="…") under Manifest V3's CSP,
// so broken images are handled here instead.
export function attachImageFallback(root, placeholderClass) {
  root.querySelectorAll('img[data-fallback]').forEach(img => {
    img.addEventListener('error', () => {
      const ph = document.createElement('div');
      ph.className = placeholderClass;
      ph.textContent = '🛍️';
      img.replaceWith(ph);
    }, { once: true });
  });
}
