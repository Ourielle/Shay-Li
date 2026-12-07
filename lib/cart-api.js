// Data-access layer for carts and cart items. The popup and the full-list page
// both go through these functions instead of building REST queries themselves.

import { dbGet, dbInsert, dbUpdate, dbDelete } from './supabase.js';

export async function getOrCreateCart(userId) {
  const carts = await dbGet(
    'carts',
    `user_id=eq.${encodeURIComponent(userId)}&select=id,share_token,sharing_on,name&order=created_at.asc&limit=1`
  );
  if (carts?.length) return carts[0];
  const created = await dbInsert('carts', { user_id: userId, name: 'My Wishlist' });
  return created[0];
}

export async function listItems(cartId) {
  const result = await dbGet(
    'cart_items',
    `cart_id=eq.${encodeURIComponent(cartId)}&select=*&order=added_at.desc`
  );
  return Array.isArray(result) ? result : [];
}

export async function addItem(cartId, item) {
  const [created] = await dbInsert('cart_items', { cart_id: cartId, ...item });
  return created;
}

export async function removeItem(itemId) {
  return dbDelete('cart_items', `id=eq.${encodeURIComponent(itemId)}`);
}

export async function setSharing(cartId, on) {
  return dbUpdate('carts', `id=eq.${encodeURIComponent(cartId)}`, { sharing_on: on });
}

// TODO(you): add `updateItem(itemId, fields)` here (hint: dbUpdate on
// 'cart_items' with `id=eq.<id>`), then use it for the "edit item" task in
// ROADMAP.md.
