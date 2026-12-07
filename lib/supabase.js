// Lightweight Supabase REST client — no build step required.
// Project URL and key are configured in lib/config.js.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
export { SUPABASE_URL, SUPABASE_ANON_KEY };

// ── Auth ───────────────────────────────────────────────────────────────────────

export async function signUp(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email, password }),
  });
  return res.json();
}

export async function signIn(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (data.access_token) {
    await chrome.storage.local.set({
      session: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        user: data.user,
        expires_at: Date.now() + data.expires_in * 1000,
      },
    });
  }
  return data;
}

export async function signOut() {
  const session = await getSession();
  if (session) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: authHeaders(session.access_token),
    });
  }
  await chrome.storage.local.remove('session');
}

export async function getSession() {
  const { session } = await chrome.storage.local.get('session');
  if (!session) return null;
  if (Date.now() > session.expires_at - 60_000) {
    return refreshSession(session.refresh_token);
  }
  return session;
}

async function refreshSession(refresh_token) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ refresh_token }),
  });
  const data = await res.json();
  if (data.access_token) {
    const session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      user: data.user,
      expires_at: Date.now() + data.expires_in * 1000,
    };
    await chrome.storage.local.set({ session });
    return session;
  }
  await chrome.storage.local.remove('session');
  return null;
}

// ── Database helpers ───────────────────────────────────────────────────────────

export async function dbGet(table, params = '') {
  const session = await getSession();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: authHeaders(session?.access_token),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function dbGetPublic(table, params = '') {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: jsonHeaders(),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function dbInsert(table, body) {
  const session = await getSession();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...authHeaders(session?.access_token), Prefer: 'return=representation' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function dbUpdate(table, filter, body) {
  const session = await getSession();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filter}`, {
    method: 'PATCH',
    headers: { ...authHeaders(session?.access_token), Prefer: 'return=representation' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function dbDelete(table, filter) {
  const session = await getSession();
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filter}`, {
    method: 'DELETE',
    headers: authHeaders(session?.access_token),
  });
  if (!res.ok) throw new Error(await res.text());
  return true;
}

// Call a Postgres function exposed through PostgREST (`/rest/v1/rpc/<fn>`).
export async function dbRpc(fn, args = {}, { auth = true } = {}) {
  const session = auth ? await getSession() : null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: authHeaders(session?.access_token),
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function jsonHeaders() {
  return {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_ANON_KEY,
  };
}

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_ANON_KEY,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}
