import { signIn, signOut, getSession } from './lib/supabase.js';
import { getOrCreateCart, listItems, removeItem, setSharing } from './lib/cart-api.js';
import { getPlan } from './lib/plan.js';
import { SHARE_PAGE_URL, UPGRADE_URL } from './lib/config.js';
import { formatPrice, escHtml, safeUrl, relativeDate, sortItems, attachImageFallback } from './lib/utils.js';

let session = null;
let cart    = null;
let items   = [];
let sort    = 'newest';
let plan    = { plan: 'pro', canShare: true };

// ── Boot ─────────────────────────────────────────────────────────────────────

async function boot() {
  session = await getSession();
  if (!session) {
    show('auth-screen');
    return;
  }
  show('main');
  await loadCart();
}

// ── Auth ─────────────────────────────────────────────────────────────────────

$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('auth-btn');
  btn.disabled = true; btn.textContent = 'Signing in…';
  hide('auth-error');

  const data = await signIn($('email').value.trim(), $('password').value);
  if (!data.access_token) {
    showErr(data.error_description || data.error?.message || data.msg || 'Sign in failed');
    btn.disabled = false; btn.textContent = 'Sign In';
    return;
  }
  session = await getSession();
  hide('auth-screen');
  show('main');
  await loadCart();
});

$('btn-signout').addEventListener('click', async () => {
  await signOut();
  location.reload();
});

// ── Cart ─────────────────────────────────────────────────────────────────────

async function loadCart() {
  try {
    [cart, plan] = await Promise.all([
      getOrCreateCart(session.user.id),
      getPlan(session.user.id),
    ]);

    $('sharing-toggle').checked = !!cart.sharing_on;
    cart.sharing_on ? show('btn-copy-link') : hide('btn-copy-link');

    await loadItems();
  } catch (e) {
    console.error('[Shay-Li] loadCart:', e);
  }
}

async function loadItems() {
  try {
    items = await listItems(cart.id);
  } catch (e) {
    console.error('[Shay-Li] loadItems:', e);
    items = [];
  }
  render();
}

// ── Render ────────────────────────────────────────────────────────────────────

function render() {
  // TODO(you): filter `items` by a search box before sorting. See ROADMAP.md, task 3.
  const sorted = sortItems(items, sort);
  const grid   = $('grid');
  grid.innerHTML = '';

  const count = sorted.length;
  $('item-count-label').textContent = count === 0 ? '' : `${count} item${count !== 1 ? 's' : ''}`;

  if (!count) { show('empty-state'); return; }
  hide('empty-state');

  sorted.forEach(item => grid.appendChild(buildCard(item)));
}

function buildCard(item) {
  const card = document.createElement('div');
  card.className = `card${item.is_in_stock === false ? ' out-of-stock' : ''}`;

  const img = item.image_url
    ? `<img class="card-img" src="${esc(safeUrl(item.image_url))}" alt="" loading="lazy" data-fallback />`
    : `<div class="card-img-placeholder">🛍️</div>`;

  const opts = Object.entries(item.selected_options || {});
  const optsHtml = opts.length
    ? `<div class="card-opts">${opts.map(([k,v]) => `<span class="card-opt">${esc(k)}: ${esc(v)}</span>`).join('')}</div>`
    : '';

  card.innerHTML = `
    <div class="card-img-wrap">
      ${img}
      ${item.is_in_stock === false ? '<span class="oos-badge">Out of stock</span>' : ''}
    </div>
    <div class="card-body">
      ${item.site_name ? `<div class="card-site">${esc(item.site_name)}</div>` : ''}
      <div class="card-title">${esc(item.title || 'Untitled')}</div>
      ${item.price ? `<div class="card-price">${fmtPrice(item.price, item.currency)}</div>` : ''}
      ${optsHtml}
      ${item.note ? `<div class="card-note">"${esc(item.note)}"</div>` : ''}
      <div class="card-date">Added ${relativeDate(item.added_at)}</div>
    </div>
    <div class="card-actions">
      <a href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer" class="btn-open">Open item ↗</a>
      <button class="btn-delete" data-id="${esc(item.id)}" title="Remove">✕</button>
    </div>
  `;

  card.querySelector('.btn-delete').addEventListener('click', () => deleteItem(item.id));
  attachImageFallback(card, 'card-img-placeholder');
  return card;
}

async function deleteItem(id) {
  try {
    await removeItem(id);
    items = items.filter(i => i.id !== id);
    render();
    toast('Removed from wishlist');
  } catch (_) { toast('Failed to remove'); }
}

// ── Sort ──────────────────────────────────────────────────────────────────────

document.querySelectorAll('.sort-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    sort = btn.dataset.sort;
    render();
  });
});

// ── Sharing ───────────────────────────────────────────────────────────────────

$('sharing-toggle').addEventListener('change', async (e) => {
  const on = e.target.checked;
  if (on && !plan.canShare) {
    e.target.checked = false;
    if (confirm('Sharing your list as a web page is a Pro feature. Upgrade now?')) {
      window.open(UPGRADE_URL, '_blank', 'noopener');
    }
    return;
  }
  try {
    await setSharing(cart.id, on);
    cart.sharing_on = on;
    on ? show('btn-copy-link') : hide('btn-copy-link');
    toast(on ? 'Sharing enabled' : 'Sharing disabled');
  } catch (_) {
    e.target.checked = !on;
    toast('Failed to update sharing');
  }
});

$('btn-copy-link').addEventListener('click', () => {
  const link = `${SHARE_PAGE_URL}?cart=${encodeURIComponent(cart.share_token)}`;
  navigator.clipboard.writeText(link).then(() => toast('Link copied! 🔗'));
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function $(id) { return document.getElementById(id); }
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function showErr(msg) { const el = $('auth-error'); el.textContent = msg; el.classList.remove('hidden'); }

const esc = escHtml;
const fmtPrice = formatPrice;

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2500);
}

boot();
