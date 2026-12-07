import {
  signIn, signUp, signOut, getSession,
  dbGet, dbInsert, dbUpdate, dbDelete,
  SUPABASE_URL, SUPABASE_ANON_KEY,
} from './lib/supabase.js';

// ── State ─────────────────────────────────────────────────────────────────────

let session = null;
let cart = null;       // { id, share_token, sharing_on }
let items = [];        // cart_items array
let currentProduct = null; // scraped from active tab
let sortOrder = 'newest';
let authMode = 'login';

// ── Boot ──────────────────────────────────────────────────────────────────────

async function boot() {
  session = await getSession();
  if (session) {
    await showMain();
  } else {
    showAuth();
  }
}

// ── Auth ──────────────────────────────────────────────────────────────────────

function showAuth() {
  show('auth-screen');
  hide('main-screen');
}

async function showMain() {
  hide('auth-screen');
  show('main-screen');
  await Promise.all([loadCart(), scrapeCurrentTab()]);
}

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  const btn = $('auth-submit');
  btn.disabled = true;
  btn.textContent = authMode === 'login' ? 'Signing in…' : 'Creating account…';
  hideEl($('auth-error'));

  let data;
  if (authMode === 'login') {
    data = await signIn(email, password);
  } else {
    data = await signUp(email, password);
    if (!data.error) {
      data = await signIn(email, password);
    }
  }

  if (data.error || data.msg) {
    showError('auth-error', data.error?.message || data.msg || 'Something went wrong');
    btn.disabled = false;
    btn.textContent = authMode === 'login' ? 'Sign In' : 'Create Account';
    return;
  }
  session = await getSession();
  await showMain();
});

document.querySelectorAll('.auth-tabs .tab').forEach(tab => {
  tab.addEventListener('click', () => {
    authMode = tab.dataset.tab;
    document.querySelectorAll('.auth-tabs .tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    $('auth-submit').textContent = authMode === 'login' ? 'Sign In' : 'Create Account';
    hideEl($('auth-error'));
  });
});

$('btn-full-list').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('cart.html') });
});

$('btn-signout').addEventListener('click', async () => {
  await signOut();
  session = null; cart = null; items = [];
  showAuth();
});

// ── Cart loading ──────────────────────────────────────────────────────────────

async function loadCart() {
  try {
    // Get or create the user's cart
    let carts = await dbGet('carts', `user_id=eq.${session.user.id}&select=id,share_token,sharing_on,name`);
    if (!carts?.length) {
      const created = await dbInsert('carts', { user_id: session.user.id, name: 'My Wishlist' });
      cart = created[0];
    } else {
      cart = carts[0];
    }

    // Sync sharing toggle
    $('sharing-toggle').checked = cart.sharing_on;
    if (cart.sharing_on) show('btn-copy-link');
    else hide('btn-copy-link');

    await loadItems();
  } catch (e) {
    console.error('[Shay-Li] loadCart error:', e);
  }
}

async function loadItems() {
  try {
    const result = await dbGet(
      'cart_items',
      `cart_id=eq.${cart.id}&select=*&order=added_at.desc`
    );
    items = Array.isArray(result) ? result : [];
  } catch (e) {
    console.error('[Shay-Li] loadItems error:', e);
    items = [];
  }
  renderItems();
}

// ── Tab scraping ──────────────────────────────────────────────────────────────

async function scrapeCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || tab.url?.startsWith('chrome')) return;

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
    }).catch(() => null);

    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'SCRAPE_PRODUCT' }).catch(() => null);
    if (resp?.isProduct && resp.product) {
      currentProduct = resp.product;
      showAddBanner(resp.product);
    }
  } catch (_) {}
}

function showAddBanner(p) {
  $('banner-title').textContent = p.title || 'Unknown product';
  $('banner-price').textContent = p.price ? formatPrice(p.price, p.currency) : '';
  const opts = Object.entries(p.selected_options || {});
  $('banner-options').textContent = opts.length
    ? opts.map(([k, v]) => `${k}: ${v}`).join(' · ')
    : '';
  if (p.image_url) {
    $('banner-img').src = p.image_url;
    $('banner-img').style.display = '';
  } else {
    $('banner-img').style.display = 'none';
  }
  show('add-banner');
}

// ── Add item flow ─────────────────────────────────────────────────────────────

$('btn-add-item').addEventListener('click', () => openModal(currentProduct));

function openModal(p) {
  if (!p) return;
  $('modal-img').src = p.image_url || '';
  $('modal-img').style.display = p.image_url ? '' : 'none';
  $('modal-site').textContent = p.site_name || '';
  $('modal-title-input').value = p.title || '';
  $('modal-price-input').value = p.price || '';
  $('modal-currency').value = p.currency || 'USD';
  $('modal-note').value = p.note || '';
  hideEl($('modal-error'));

  // Render options chips
  const opts = Object.entries(p.selected_options || {});
  const section = $('modal-options-section');
  const list = $('modal-options-list');
  list.innerHTML = '';
  if (opts.length) {
    opts.forEach(([k, v]) => {
      const chip = document.createElement('span');
      chip.className = 'options-chip';
      chip.textContent = `${k}: ${v}`;
      list.appendChild(chip);
    });
    show('modal-options-section');
  } else {
    hide('modal-options-section');
  }

  show('modal-overlay');
}

$('modal-close').addEventListener('click', closeModal);
$('modal-overlay').addEventListener('click', (e) => {
  if (e.target === $('modal-overlay')) closeModal();
});

function closeModal() {
  hide('modal-overlay');
}

$('modal-save').addEventListener('click', async () => {
  const title = $('modal-title-input').value.trim();
  if (!title) { showError('modal-error', 'Please enter a product name'); return; }

  const btn = $('modal-save');
  btn.disabled = true;
  btn.textContent = 'Saving…';
  hideEl($('modal-error'));

  try {
    await dbInsert('cart_items', {
      cart_id: cart.id,
      url: currentProduct.url,
      title,
      price: parseFloat($('modal-price-input').value) || null,
      currency: $('modal-currency').value,
      image_url: currentProduct.image_url || null,
      site_name: currentProduct.site_name || null,
      selected_options: currentProduct.selected_options || {},
      note: $('modal-note').value.trim() || null,
    });
    closeModal();
    toast('Added to your wishlist ✓');
    await loadItems();
  } catch (e) {
    showError('modal-error', 'Failed to save. Check your connection.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save to Wishlist';
  }
});

// ── Items rendering ───────────────────────────────────────────────────────────

function renderItems() {
  const sorted = sortItems([...items], sortOrder);
  const list = $('items-list');
  list.innerHTML = '';

  $('item-count').textContent = sorted.length;

  const empty = $('empty-state');
  if (!sorted.length) {
    list.appendChild(empty);
    show('empty-state');
    return;
  }
  hideEl(empty);

  sorted.forEach(item => {
    const card = buildItemCard(item);
    list.appendChild(card);
  });
}

function buildItemCard(item) {
  const card = document.createElement('div');
  card.className = `item-card${item.is_in_stock === false ? ' out-of-stock' : ''}`;

  const thumb = item.image_url
    ? `<img class="item-thumb" src="${escHtml(item.image_url)}" alt="" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" /><div class="item-thumb-placeholder" style="display:none">🛍️</div>`
    : `<div class="item-thumb-placeholder">🛍️</div>`;

  const opts = Object.entries(item.selected_options || {});
  const optStr = opts.map(([k, v]) => `<b>${escHtml(k)}:</b> ${escHtml(v)}`).join(' · ');

  card.innerHTML = `
    ${thumb}
    <div class="item-body">
      ${item.site_name ? `<div class="item-site">${escHtml(item.site_name)}</div>` : ''}
      <div class="item-title">${escHtml(item.title || 'Untitled')}</div>
      ${item.price ? `<div class="item-price">${formatPrice(item.price, item.currency)}</div>` : ''}
      ${optStr ? `<div class="item-options">${optStr}</div>` : ''}
      ${item.note ? `<div class="item-note">${escHtml(item.note)}</div>` : ''}
    </div>
    <div class="item-actions">
      <a href="${escHtml(item.url)}" target="_blank" class="btn-open">Open ↗</a>
      <button class="btn-delete" title="Remove" data-id="${item.id}">✕</button>
    </div>
  `;

  card.querySelector('.btn-delete').addEventListener('click', () => deleteItem(item.id));
  return card;
}

async function deleteItem(id) {
  try {
    await dbDelete('cart_items', `id=eq.${id}`);
    items = items.filter(i => i.id !== id);
    renderItems();
    toast('Removed from wishlist');
  } catch (_) {
    toast('Failed to remove item');
  }
}

// ── Sorting ───────────────────────────────────────────────────────────────────

function sortItems(arr, order) {
  switch (order) {
    case 'oldest':    return arr.sort((a, b) => new Date(a.added_at) - new Date(b.added_at));
    case 'price-asc': return arr.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    case 'price-desc':return arr.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    default:          return arr.sort((a, b) => new Date(b.added_at) - new Date(a.added_at));
  }
}

$('sort-select').addEventListener('change', (e) => {
  sortOrder = e.target.value;
  renderItems();
});

// ── Sharing ───────────────────────────────────────────────────────────────────

$('sharing-toggle').addEventListener('change', async (e) => {
  const on = e.target.checked;
  try {
    await dbUpdate('carts', `id=eq.${cart.id}`, { sharing_on: on });
    cart.sharing_on = on;
    if (on) show('btn-copy-link'); else hide('btn-copy-link');
    toast(on ? 'Sharing enabled' : 'Sharing disabled');
  } catch (_) {
    e.target.checked = !on; // revert
    toast('Failed to update sharing');
  }
});

$('btn-copy-link').addEventListener('click', () => {
  const { sharePageUrl } = getConfig();
  const link = `${sharePageUrl}?cart=${cart.share_token}`;
  navigator.clipboard.writeText(link).then(() => toast('Link copied! 🔗'));
});

function getConfig() {
  return { sharePageUrl: 'https://effortless-tiramisu-1ea304.netlify.app/index.html' };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatPrice(price, currency = 'USD') {
  const symbols = { USD: '$', EUR: '€', GBP: '£', ILS: '₪', JPY: '¥', CAD: 'CA$', AUD: 'A$' };
  const sym = symbols[currency] || currency + ' ';
  return `${sym}${parseFloat(price).toFixed(currency === 'JPY' ? 0 : 2)}`;
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function $(id) { return document.getElementById(id); }
function show(id) { typeof id === 'string' ? $(id).classList.remove('hidden') : id.classList.remove('hidden'); }
function hide(id) { typeof id === 'string' ? $(id).classList.add('hidden') : id.classList.add('hidden'); }
function hideEl(el) { el.classList.add('hidden'); }

function showError(id, msg) {
  const el = $(id);
  el.textContent = msg;
  show(el);
}

let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  show(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hide(el), 2500);
}

// ── Start ─────────────────────────────────────────────────────────────────────

boot();
