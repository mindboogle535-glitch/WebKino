-- Optional Supabase SQL schema for dedicated Sub-Admin & Activity Log tables.
-- Note: WebKino already persists these records automatically in the private `webkino-meta`
-- Supabase Storage bucket when these tables are not yet created. Running this SQL in the
-- Supabase SQL Editor is optional and lets you inspect records directly in Table Editor.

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

CREATE TABLE IF NOT EXISTS public.sub_admin_sessions (
  token_hash TEXT PRIMARY KEY,
  sub_admin_id TEXT NOT NULL REFERENCES public.sub_admins(id) ON DELETE CASCADE,
  auth_version INTEGER NOT NULL DEFAULT 1,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE INDEX IF NOT EXISTS idx_sub_admin_sessions_sa ON public.sub_admin_sessions(sub_admin_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.admin_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_actor ON public.admin_activity_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON public.admin_activity_logs(action);

-- Lock down with Row Level Security (only the server's service_role key may access these tables)
ALTER TABLE public.sub_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;
