-- 0017_skins: premium full-body skins, owned through a Pix purchase (IMPL-0038, decision 2026-11-30).
-- Additive only. The five native kits are seeded here, marked paid (R$ 29,90) and active; custom skins are
-- created inactive by the dashboard and published with a PATCH after the preview. Assets live in the private
-- FILES bucket and are served only by the API. Money is integer cents (2990 = R$ 29,90).

CREATE TABLE skins (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 3 AND 40),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents BETWEEN 0 AND 50000),
  is_paid INTEGER NOT NULL DEFAULT 0 CHECK (is_paid IN (0,1)),
  is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0,1)),
  tier TEXT NOT NULL DEFAULT 'mythic' CHECK (tier IN ('mythic')),
  vfx_preset TEXT NOT NULL DEFAULT 'none' CHECK (vfx_preset IN ('none','sparks','gold_sparks','snow','frost','stardust')),
  asset_key TEXT,
  asset_hash TEXT,
  builtin INTEGER NOT NULL DEFAULT 0 CHECK (builtin IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (is_paid = 0 OR price_cents >= 200),
  CHECK (builtin = 0 OR (asset_key IS NULL AND asset_hash IS NULL))
);

CREATE TABLE user_skin_entitlements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skin_id TEXT NOT NULL REFERENCES skins(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('purchase','admin')),
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id, skin_id)
);

CREATE TABLE skin_purchases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skin_id TEXT NOT NULL REFERENCES skins(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_hash TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 200 AND 50000),
  status TEXT NOT NULL CHECK (status IN ('creating','pending','unknown','failed','paid','refunded','under_dispute','expired','cancelled')),
  provider_charge_id TEXT UNIQUE,
  br_code TEXT,
  br_code_base64 TEXT,
  dev_mode INTEGER NOT NULL DEFAULT 0 CHECK (dev_mode IN (0,1)),
  expires_at TEXT,
  paid_at TEXT,
  refunded_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_skin_purchases_user_status ON skin_purchases(user_id, status, created_at DESC);
CREATE INDEX idx_skin_purchases_skin_status ON skin_purchases(skin_id, status);
CREATE INDEX idx_skin_purchases_status_created ON skin_purchases(status, created_at DESC);

INSERT INTO skins (id, slug, name, description, price_cents, is_paid, is_active, tier, vfx_preset, builtin) VALUES
('00000000-0000-4000-8000-000000000101','full_royal_elf','Elfo Real da Oficina','Túnica verde, detalhes dourados e um gorro com sino.',2990,1,1,'mythic','sparks',1),
('00000000-0000-4000-8000-000000000102','full_imperial_nutcracker','Quebra-Nozes Imperial','Farda vermelha e dourada, shako com pluma e sabre.',2990,1,1,'mythic','gold_sparks',1),
('00000000-0000-4000-8000-000000000103','full_frost_guardian','Guardião Glacial','Armadura de cristal, asas de gelo e coroa flutuante.',2990,1,1,'mythic','snow',1),
('00000000-0000-4000-8000-000000000104','full_arcane_snowman','Golem de Neve Arcano','Esferas de neve esculpidas, cartola rúnica e cachecol animado.',2990,1,1,'mythic','frost',1),
('00000000-0000-4000-8000-000000000105','full_celestial_reindeer','Rena Celestial','Galhadas com orbes, manto estelar e rastro de poeira estelar.',2990,1,1,'mythic','stardust',1);
