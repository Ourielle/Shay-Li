-- ============================================================================
-- 003 — Freemium: saving is free, sharing is Pro
--
-- DON'T RUN THIS YET. Run it when payments are ready (docs/FREEMIUM.md), at
-- the same time as setting FREEMIUM_ENABLED = true in lib/config.js.
-- Running it early makes every existing share link show "locked".
-- Requires 002 first.
-- ============================================================================

-- ── Profiles: one row per user, holds the plan ──────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan                TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  stripe_customer_id  TEXT UNIQUE,
  plan_updated_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Users may READ their own plan (the extension shows the upgrade button)…
CREATE POLICY "read own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);
-- …but there is deliberately NO insert/update policy: only the payment webhook,
-- which uses the service-role key, can change `plan`. Users can't upgrade
-- themselves by sending a PATCH request.

-- Create a profile automatically for every new sign-up.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill users who signed up before this migration.
INSERT INTO profiles (id) SELECT id FROM auth.users ON CONFLICT DO NOTHING;

-- ── Share page only works for Pro owners ────────────────────────────────────
-- Same function as 002, plus the plan check. A free user's link returns
-- {"locked": true} so the share page can show a friendly message.
CREATE OR REPLACE FUNCTION public.get_shared_cart(p_token TEXT)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p.plan IS DISTINCT FROM 'pro' THEN json_build_object('locked', true)
    ELSE json_build_object(
      'name',  c.name,
      'items', COALESCE((
        SELECT json_agg(i ORDER BY i.added_at DESC)
        FROM (
          SELECT id, url, title, price, currency, image_url, site_name,
                 selected_options, note, is_in_stock, added_at
          FROM cart_items
          WHERE cart_id = c.id
        ) i
      ), '[]'::json)
    )
  END
  FROM carts c
  LEFT JOIN profiles p ON p.id = c.user_id
  WHERE c.share_token = p_token
    AND c.sharing_on = true;
$$;

-- TODO(you): manually make yourself Pro to test, in the SQL editor:
--   UPDATE profiles SET plan = 'pro' WHERE id = (SELECT id FROM auth.users WHERE email = '<your email>');
