-- ============================================================================
-- WebKino Complete Supabase SQL Schema
-- Copy and paste this entire script into your Supabase SQL Editor and click RUN.
-- ============================================================================

-- 1. Users table
CREATE TABLE IF NOT EXISTS public.users (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin', 'sub_admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Sessions table
CREATE TABLE IF NOT EXISTS public.sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Templates table
CREATE TABLE IF NOT EXISTS public.templates (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('fashion', 'electronics', 'grocery', 'cosmetics')),
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  tagline_en TEXT NOT NULL,
  tagline_bn TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_bn TEXT NOT NULL,
  price_code INTEGER NOT NULL,
  price_setup INTEGER NOT NULL,
  tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  features_en JSONB NOT NULL DEFAULT '[]'::jsonb,
  features_bn JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT NOT NULL,
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  accent_color TEXT NOT NULL DEFAULT '#1D4ED8',
  live_demo_url TEXT NOT NULL DEFAULT '',
  github_repo TEXT NOT NULL DEFAULT '',
  github_ref TEXT NOT NULL DEFAULT 'main',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Orders table
CREATE TABLE IF NOT EXISTS public.orders (
  id BIGSERIAL PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  template_id BIGINT NOT NULL REFERENCES public.templates(id) ON DELETE RESTRICT,
  package_type TEXT NOT NULL CHECK (package_type IN ('code', 'setup')),
  amount INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  sender_number TEXT NOT NULL,
  trx_id TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL,
  customer_notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  license_key TEXT,
  download_count INTEGER NOT NULL DEFAULT 0,
  max_downloads INTEGER NOT NULL DEFAULT 5,
  admin_notes TEXT DEFAULT '',
  setup_store_name TEXT DEFAULT '',
  setup_logo_url TEXT DEFAULT '',
  setup_domain_info TEXT DEFAULT '',
  setup_contact_info TEXT DEFAULT '',
  setup_submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tickets table
CREATE TABLE IF NOT EXISTS public.tickets (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  order_id BIGINT REFERENCES public.orders(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Ticket Messages table
CREATE TABLE IF NOT EXISTS public.ticket_messages (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('customer', 'admin', 'sub_admin')),
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. App Meta / Settings table
CREATE TABLE IF NOT EXISTS public.app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 8. Deleted Template Notices table
CREATE TABLE IF NOT EXISTS public.deleted_template_notices (
  id BIGSERIAL PRIMARY KEY,
  slug TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  order_count INTEGER NOT NULL DEFAULT 0,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Sub-Admins table
CREATE TABLE IF NOT EXISTS public.sub_admins (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  firebase_uid TEXT NOT NULL UNIQUE,
  firebase_email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'sub_admin' CHECK (role = 'sub_admin'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  auth_version INTEGER NOT NULL DEFAULT 1,
  created_by_id BIGINT,
  created_by_name TEXT NOT NULL DEFAULT 'Main Admin',
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Sub-Admin Sessions table
CREATE TABLE IF NOT EXISTS public.sub_admin_sessions (
  token_hash TEXT PRIMARY KEY,
  sub_admin_id TEXT NOT NULL REFERENCES public.sub_admins(id) ON DELETE CASCADE,
  auth_version INTEGER NOT NULL DEFAULT 1,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Admin Activity Logs table
CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id TEXT PRIMARY KEY,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'sub_admin')),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  entity_label TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  previous_data JSONB,
  updated_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sub_admin_sessions_sa ON public.sub_admin_sessions(sub_admin_id);
CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_tickets_user ON public.tickets(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_ticket ON public.ticket_messages(ticket_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.admin_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor ON public.admin_activity_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON public.admin_activity_logs(action);

-- 12. Management Systems table (Admin-controlled Mega Dropdown)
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

-- Public visitors: read-only access strictly to active systems
DROP POLICY IF EXISTS "Public can read active management systems" ON public.management_systems;
CREATE POLICY "Public can read active management systems"
  ON public.management_systems
  FOR SELECT
  TO anon, authenticated
  USING (status = 'active');

-- Writes are performed exclusively through the authenticated Express backend using the service role key.

-- 13. Private Management System Integrations (API keys & callback URLs; service-role only)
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

-- 14. External Orders from connected Management Systems (service-role only)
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

-- 15. Standalone API Keys (service-role only; no Management System entry required)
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
