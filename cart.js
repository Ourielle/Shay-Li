import {
  signIn, signOut, getSession,
  dbGet, dbInsert, dbUpdate, dbDelete,
} from './lib/supabase.js';

const SHARE_PAGE = 'https://effortless-tiramisu-1ea304.netlify.app/index.html';

let session = null;
let cart    = null;
let items   = [];
let sort    = 'newest';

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
  if (data.error) {
    showErr(data.error.message || 'Sign in failed');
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
    let carts = await dbGet('carts', `user_id=eq.${session.user.id}&select=id,share_token,sharing_on,name`);
    if (!carts?.length) {
      const created = await dbInsert('carts', { user_id: session.user.id, name: 'My Wishlist' });
      cart = created[0];
    } else {
      cart = carts[0];
    }

    $('sharing-toggle').checked = !!cart.sharing_on;
    cart.sharing_on ? show('btn-copy-link') : hide('btn-copy-link');

    await loadItems();
  } catch (e) {
    console.error('[Shay-Li] loadCart:', e);
  }
}

async function loadItems() {
  try {
    const result = await dbGet('cart_items', `cart_id=eq.${cart.id}&select=*&order=added_at.desc`);
    items = Array.isArray(result) ? result : [];
  } catch (e) {
    console.error('[Shay-Li] loadItems:', e);
    items = [];
  }
  render();
}

// ── Render ────────────────────────────────────────────────────────────────────

function render() {
  const sorted = sortItems([...items], sort);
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
    ? `<img class="card-img" src="${esc(item.image_url)}" alt="" loading="lazy"
          onerror="this.parentElement.innerHTML='<div class=card-img-placeholder>🛍️</div>'" />`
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
      <div class="card-date">Added ${relDate(item.added_at)}</div>
    </div>
    <div class="card-actions">
      <a href="${esc(item.url)}" target="_blank" class="btn-open">Open item ↗</a>
      <button class="btn-delete" data-id="${item.id}" title="Remove">✕</button>
    </div>
  `;

  card.querySelector('.btn-delete').addEventListener('click', () => deleteItem(item.id));
  return card;
}

async function deleteItem(id) {
  try {
    await dbDelete('cart_items', `id=eq.${id}`);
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

function sortItems(arr, order) {
  switch (order) {
    case 'oldest':    return arr.sort((a,b) => new Date(a.added_at) - new Date(b.added_at));
    case 'price-asc': return arr.sort((a,b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    case 'price-desc':return arr.sort((a,b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    default:          return arr.sort((a,b) => new Date(b.added_at) - new Date(a.added_at));
  }
}

// ── Sharing ───────────────────────────────────────────────────────────────────

$('sharing-toggle').addEventListener('change', async (e) => {
  const on = e.target.checked;
  try {
    await dbUpdate('carts', `id=eq.${cart.id}`, { sharing_on: on });
    cart.sharing_on = on;
    on ? show('btn-copy-link') : hide('btn-copy-link');
    toast(on ? 'Sharing enabled' : 'Sharing disabled');
  } catch (_) {
    e.target.checked = !on;
    toast('Failed to update sharing');
  }
});

$('btn-copy-link').addEventListener('click', () => {
  const link = `${SHARE_PAGE}?cart=${cart.share_token}`;
  navigator.clipboard.writeText(link).then(() => toast('Link copied! 🔗'));
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function $(id) { return document.getElementById(id); }
function show(id) { $(id).classList.remove('hidden'); }
function hide(id) { $(id).classList.add('hidden'); }
function showErr(msg) { const el = $('auth-error'); el.textContent = msg; el.classList.remove('hidden'); }

function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function fmtPrice(price, currency = 'USD') {
  const sym = { USD:'$', EUR:'€', GBP:'£', ILS:'₪', JPY:'¥', CAD:'CA$', AUD:'A$' }[currency] ?? currency + ' ';
  return `${sym}${parseFloat(price).toFixed(currency === 'JPY' ? 0 : 2)}`;
}
function relDate(iso) {
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000);
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7)   return `${d} days ago`;
  if (d < 30)  return `${Math.floor(d/7)} weeks ago`;
  return new Date(iso).toLocaleDateString();
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2500);
}

boot();
