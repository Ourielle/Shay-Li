-- ============================================
-- Shay-Li: Supabase Schema
-- Run this in your Supabase SQL editor
-- ============================================

-- Enable UUID extension (usually already enabled)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Carts ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS carts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name         TEXT NOT NULL DEFAULT 'My Wishlist',
  share_token  TEXT UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  sharing_on   BOOLEAN DEFAULT false,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- ── Cart Items ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cart_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id          UUID REFERENCES carts(id) ON DELETE CASCADE NOT NULL,
  url              TEXT NOT NULL,
  title            TEXT,
  price            NUMERIC(10,2),
  currency         TEXT DEFAULT 'USD',
  image_url        TEXT,
  site_name        TEXT,
  selected_options JSONB DEFAULT '{}',  -- e.g. {"Size":"M","Color":"Blue"}
  note             TEXT,
  is_in_stock      BOOLEAN DEFAULT true,
  added_at         TIMESTAMPTZ DEFAULT now(),
  last_checked     TIMESTAMPTZ DEFAULT now()
);

-- ── Indexes ────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS cart_items_cart_id_idx ON cart_items(cart_id);
CREATE INDEX IF NOT EXISTS carts_share_token_idx  ON carts(share_token);
CREATE INDEX IF NOT EXISTS carts_user_id_idx      ON carts(user_id);

-- ── Row Level Security ─────────────────────────────────────────────────────────
ALTER TABLE carts      ENABLE ROW LEVEL SECURITY;
ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;

-- Carts: owner has full access
CREATE POLICY "owner full access" ON carts
  FOR ALL USING (auth.uid() = user_id);

-- Carts: anyone can read a cart if sharing is on (for the share page)
CREATE POLICY "public read via share" ON carts
  FOR SELECT USING (sharing_on = true);

-- Cart items: owner has full access (via their cart)
CREATE POLICY "owner full access" ON cart_items
  FOR ALL USING (
    cart_id IN (SELECT id FROM carts WHERE user_id = auth.uid())
  );

-- Cart items: public read if the cart has sharing on
CREATE POLICY "public read via shared cart" ON cart_items
  FOR SELECT USING (
    cart_id IN (SELECT id FROM carts WHERE sharing_on = true)
  );

-- ── Grant anon (unauthenticated) read access ───────────────────────────────────
-- Without these, the RLS policies above won't work for visitors who aren't logged in
GRANT USAGE  ON SCHEMA public    TO anon;
GRANT SELECT ON TABLE  carts      TO anon;
GRANT SELECT ON TABLE  cart_items TO anon;
