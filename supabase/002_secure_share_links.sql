-- ============================================================================
-- 002 — Secure share links
--
-- Problem with 001: the "public read via share" policies let anyone with the
-- (public) anon key run  GET /rest/v1/carts?sharing_on=eq.true&select=*
-- and list EVERY shared cart together with its share_token. The token in the
-- link therefore protected nothing.
--
-- Fix: visitors no longer read the tables directly. They call one function,
-- get_shared_cart(token), which returns a single cart only when the exact
-- token is given.
--
-- ORDER MATTERS: deploy the new share/index.html first (it already calls this
-- function), then run this file in the Supabase SQL editor.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_shared_cart(p_token TEXT)
RETURNS JSON
LANGUAGE sql
STABLE
SECURITY DEFINER            -- runs with the owner's rights, so RLS is bypassed…
SET search_path = public    -- …which is why it must only return what we choose
AS $$
  SELECT json_build_object(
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
  FROM carts c
  WHERE c.share_token = p_token
    AND c.sharing_on = true;
$$;

REVOKE ALL     ON FUNCTION public.get_shared_cart(TEXT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.get_shared_cart(TEXT) TO anon, authenticated;

-- Close the old direct-read path.
DROP POLICY IF EXISTS "public read via share"       ON carts;
DROP POLICY IF EXISTS "public read via shared cart" ON cart_items;
REVOKE SELECT ON TABLE carts, cart_items FROM anon;
