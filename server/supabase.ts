import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const UPLOADS_BUCKET = 'webkino-uploads';
export const META_BUCKET = 'webkino-meta';

export const isSupabaseConfigured = Boolean(isValidHttpUrl(supabaseUrl) && supabaseKey.length > 0);

if (!isSupabaseConfigured) {
  console.warn(
    '[WebKino Supabase] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing. Running in temporary local SQLite mode.'
  );
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

export async function ensureStorageBuckets(): Promise<void> {
  if (!supabase) return;
  const { data: existing, error: listErr } = await supabase.storage.listBuckets();
  if (listErr) {
    console.warn('[WebKino Supabase] Could not list storage buckets:', listErr.message);
    return;
  }
  const names = new Set((existing || []).map((b) => b.name));

  if (!names.has(UPLOADS_BUCKET)) {
    const { error } = await supabase.storage.createBucket(UPLOADS_BUCKET, {
      public: true,
      fileSizeLimit: 2 * 1024 * 1024,
      allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    });
    if (error && !error.message.toLowerCase().includes('already exists')) {
      console.warn('[WebKino Supabase] Could not create uploads bucket:', error.message);
    }
  }

  if (!names.has(META_BUCKET)) {
    const { error } = await supabase.storage.createBucket(META_BUCKET, {
      public: false,
      fileSizeLimit: 5 * 1024 * 1024,
    });
    if (error && !error.message.toLowerCase().includes('already exists')) {
      console.warn('[WebKino Supabase] Could not create meta bucket:', error.message);
    }
  } else {
    const metaBucketInfo = (existing || []).find((b) => b.name === META_BUCKET);
    if (metaBucketInfo && (metaBucketInfo.file_size_limit ?? 0) < 5 * 1024 * 1024) {
      await supabase.storage
        .updateBucket(META_BUCKET, {
          public: false,
          fileSizeLimit: 5 * 1024 * 1024,
        })
        .catch(() => {});
    }
  }
}

export function getPublicUploadUrl(filename: string): string | null {
  if (!supabase) return null;
  const { data } = supabase.storage.from(UPLOADS_BUCKET).getPublicUrl(filename);
  return data?.publicUrl || null;
}
