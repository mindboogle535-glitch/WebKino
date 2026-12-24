-- Dedicated migration script for WebKino Management Systems Mega Dropdown
-- Run this in your Supabase SQL Editor to enable the PostgreSQL table & RLS policies.

CREATE TABLE IF NOT EXISTS public.management_systems (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'LayoutGrid',
  destination_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'inactive')) DEFAULT 'active',
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_management_systems_status_order
  ON public.management_systems(status, display_order);

ALTER TABLE public.management_systems ENABLE ROW LEVEL SECURITY;

-- Public visitors have read-only access to active systems only
DROP POLICY IF EXISTS "Public can read active management systems" ON public.management_systems;
CREATE POLICY "Public can read active management systems"
  ON public.management_systems
  FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

-- All insert/update/delete operations are restricted to the backend service role
-- (enforced via server-side Main Admin authentication on /api/admin/management-systems*).

-- Private server-only credentials for external management system webhooks (NO public RLS policy)
CREATE TABLE IF NOT EXISTS public.management_system_integrations (
  management_system_id TEXT PRIMARY KEY REFERENCES public.management_systems(id) ON DELETE CASCADE,
  api_key_hash TEXT NOT NULL,
  api_key_prefix TEXT NOT NULL,
  api_key_encrypted TEXT NOT NULL DEFAULT '',
  callback_url TEXT NOT NULL DEFAULT '',
  callback_secret TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.management_system_integrations
  ADD COLUMN IF NOT EXISTS api_key_encrypted TEXT NOT NULL DEFAULT '';

ALTER TABLE public.management_system_integrations ENABLE ROW LEVEL SECURITY;

-- Incoming orders from connected external management systems (NO public RLS policy; backend service role only)
CREATE TABLE IF NOT EXISTS public.external_orders (
  id TEXT PRIMARY KEY,
  management_system_id TEXT NOT NULL,
  management_system_name TEXT NOT NULL,
  external_order_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  plan_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BDT',
  payment_method TEXT NOT NULL DEFAULT '',
  sender_number TEXT NOT NULL DEFAULT '',
  trx_id TEXT NOT NULL DEFAULT '',
  customer_notes TEXT NOT NULL DEFAULT '',
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
  admin_notes TEXT NOT NULL DEFAULT '',
  callback_status TEXT NOT NULL DEFAULT 'none',
  callback_last_error TEXT NOT NULL DEFAULT '',
  callback_sent_at TIMESTAMPTZ,
  reviewed_by_name TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (management_system_id, external_order_id)
);

CREATE INDEX IF NOT EXISTS idx_external_orders_status_created
  ON public.external_orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_external_orders_system
  ON public.external_orders(management_system_id);

ALTER TABLE public.external_orders ENABLE ROW LEVEL SECURITY;

-- Optional standalone API keys (allows generating EXTERNAL_ADMIN_API_KEY without adding a Management System to the Navbar)
CREATE TABLE IF NOT EXISTS public.standalone_api_keys (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT 'External System',
  api_key_hash TEXT NOT NULL,
  api_key_prefix TEXT NOT NULL,
  api_key_encrypted TEXT NOT NULL DEFAULT '',
  callback_url TEXT NOT NULL DEFAULT '',
  callback_secret TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.standalone_api_keys
  ADD COLUMN IF NOT EXISTS api_key_encrypted TEXT NOT NULL DEFAULT '';

ALTER TABLE public.standalone_api_keys ENABLE ROW LEVEL SECURITY;
