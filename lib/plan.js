// Freemium plan lookup. Saving items is free for everyone; sharing the list
// as a public page requires the "pro" plan.
//
// This is the *client-side* check, used only to show the right UI. The real
// enforcement happens in the database (supabase/003_freemium.sql): the
// get_shared_cart() function refuses to return a cart whose owner isn't Pro,
// so editing this file can't unlock sharing for free.

import { FREEMIUM_ENABLED } from './config.js';
import { dbGet } from './supabase.js';

export async function getPlan(userId) {
  if (!FREEMIUM_ENABLED) return { plan: 'pro', canShare: true };
  try {
    const rows = await dbGet('profiles', `id=eq.${encodeURIComponent(userId)}&select=plan`);
    const plan = rows?.[0]?.plan ?? 'free';
    return { plan, canShare: plan === 'pro' };
  } catch {
    return { plan: 'free', canShare: false };
  }
}
