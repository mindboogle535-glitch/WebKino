import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  db,
  initDatabase,
  hashPassword,
  UPLOADS_DIR,
  type OrderStatus,
  type PackageType,
  type PaymentMethod,
  type TemplateCategory,
  type TicketStatus,
  type UserRole,
} from './db.js';
import {
  supabase,
  isSupabaseConfigured,
  ensureStorageBuckets,
  UPLOADS_BUCKET,
  META_BUCKET,
  getPublicUploadUrl,
} from './supabase.js';

export interface AuthUser {
  id: number;
  sub_admin_id?: string;
  user_id?: string;
  name: string;
  email: string;
  role: UserRole;
  is_active?: boolean;
  created_at: string;
}

export interface UserWithPassword extends AuthUser {
  password_hash: string;
}

export interface SubAdminRecord {
  id: string;
  name: string;
  user_id: string;
  firebase_uid: string;
  firebase_email: string;
  role: 'sub_admin';
  is_active: boolean;
  auth_version: number;
  created_by_id: number | null;
  created_by_name: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubAdminPublic {
  id: string;
  name: string;
  user_id: string;
  role: 'sub_admin';
  is_active: boolean;
  auth_linked: boolean;
  created_by_name: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ActivityAction =
  | 'template_created'
  | 'template_updated'
  | 'template_deleted'
  | 'order_approved'
  | 'order_rejected'
  | 'order_status_updated'
  | 'order_deleted'
  | 'coupon_created'
  | 'coupon_updated'
  | 'coupon_deleted'
  | 'rating_deleted'
  | 'settings_updated'
  | 'sub_admin_created'
  | 'sub_admin_updated'
  | 'sub_admin_password_changed'
  | 'sub_admin_status_changed'
  | 'sub_admin_deleted'
  | 'sub_admin_login'
  | 'management_system_created'
  | 'management_system_updated'
  | 'management_system_deleted'
  | 'external_order_approved'
  | 'external_order_rejected'
  | 'external_order_deleted';

export type ActivityEntityType =
  | 'template'
  | 'order'
  | 'coupon'
  | 'rating'
  | 'sub_admin'
  | 'settings'
  | 'auth'
  | 'management_system'
  | 'external_order';

export type ManagementSystemStatus = 'active' | 'inactive';

export type ExternalOrderStatus = 'pending' | 'approved' | 'rejected';

export type ExternalOrderCallbackStatus = 'none' | 'sent' | 'failed' | 'skipped';

export interface ManagementSystemIntegrationRecord {
  management_system_id: string;
  api_key_hash: string;
  api_key_prefix: string;
  api_key_encrypted: string;
  callback_url: string;
  callback_secret: string;
  created_at: string;
  updated_at: string;
}

export interface ManagementSystemIntegrationPublic {
  has_key: boolean;
  has_recoverable_key: boolean;
  api_key_prefix: string;
  callback_url: string;
  updated_at: string;
}

export interface StandaloneApiKeyRecord {
  id: string;
  label: string;
  api_key_hash: string;
  api_key_prefix: string;
  api_key_encrypted: string;
  callback_url: string;
  callback_secret: string;
  created_at: string;
  updated_at: string;
}

export interface StandaloneApiKeyPublic {
  id: string;
  label: string;
  has_key: boolean;
  has_recoverable_key: boolean;
  api_key_prefix: string;
  callback_url: string;
  updated_at: string;
}

export interface ExternalOrderRecord {
  id: string;
  management_system_id: string;
  management_system_name: string;
  external_order_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  plan_name: string;
  amount: number;
  currency: string;
  payment_method: string;
  sender_number: string;
  trx_id: string;
  customer_notes: string;
  metadata_json: Record<string, unknown>;
  status: ExternalOrderStatus;
  admin_notes: string;
  callback_status: ExternalOrderCallbackStatus;
  callback_last_error: string;
  callback_sent_at: string | null;
  reviewed_by_name: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ManagementSystemRecord {
  id: string;
  name: string;
  description: string;
  icon: string;
  destination_url: string;
  status: ManagementSystemStatus;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface CouponRecord {
  id: string;
  code: string;
  discount_percent: number;
  is_active: boolean;
  usage_count: number;
  created_by_role: 'admin' | 'sub_admin';
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceRatingRecord {
  id: string;
  user_id: number;
  user_name: string;
  user_email: string;
  rating: number;
  comment: string;
  created_at: string;
  updated_at: string;
}

export interface ActivityLogRecord {
  id: string;
  actor_role: 'admin' | 'sub_admin';
  actor_id: string;
  actor_name: string;
  actor_user_id: string;
  action: ActivityAction;
  entity_type: ActivityEntityType;
  entity_id: string;
  entity_label: string;
  summary: string;
  previous_data: Record<string, unknown> | null;
  updated_data: Record<string, unknown> | null;
  created_at: string;
}

export type SessionRecord =
  | {
      actor_type: 'user';
      user_id: number;
      expires_at: number;
    }
  | {
      actor_type: 'sub_admin';
      sub_admin_id: string;
      auth_version: number;
      expires_at: number;
    };

export interface TemplateInput {
  slug: string;
  category: TemplateCategory;
  name_en: string;
  name_bn: string;
  tagline_en: string;
  tagline_bn: string;
  description_en: string;
  description_bn: string;
  price_code: number;
  price_setup: number;
  tech_stack: string[];
  features_en: string[];
  features_bn: string[];
  image_url: string;
  image_urls: string[];
  accent_color: string;
  live_demo_url: string;
  github_repo: string;
  github_ref: string;
}

export interface TemplateUpdateInput {
  category: TemplateCategory;
  name_en: string;
  name_bn: string;
  tagline_en: string;
  tagline_bn: string;
  description_en: string;
  description_bn: string;
  price_code: number;
  price_setup: number;
  tech_stack: string[];
  features_en: string[];
  features_bn: string[];
  image_url: string;
  image_urls: string[];
  live_demo_url: string;
  github_repo: string;
  github_ref: string;
}

export interface FormattedTemplate {
  id: number;
  slug: string;
  category: string;
  name_en: string;
  name_bn: string;
  tagline_en: string;
  tagline_bn: string;
  description_en: string;
  description_bn: string;
  price_code: number;
  price_setup: number;
  tech_stack: string[];
  features_en: string[];
  features_bn: string[];
  image_url: string;
  image_urls: string[];
  accent_color: string;
  live_demo_url: string;
  created_at: string;
  updated_at: string;
}

export interface FormattedAdminTemplate extends FormattedTemplate {
  github_repo: string;
  github_ref: string;
  order_count: number;
  is_deleted: number;
  deleted_at: string | null;
}

export class StoreError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

const MAX_TEMPLATE_IMAGES = 5;
const SESSION_CACHE_MAX = 500;
const sessionCache = new Map<string, SessionRecord>();
let hasSessionsTable = false;
let hasAppMetaTable = false;
let hasTemplateImagesColumn = false;
let hasSubAdminsTable = false;
let hasSubAdminSessionsTable = false;
let hasActivityLogsTable = false;
let hasCouponsTable = false;
let hasOrderCouponColumns = false;
let hasRatingsTable = false;
let hasManagementSystemsTable = false;
let hasSystemIntegrationsTable = false;
let hasSystemIntegrationEncryptedCol = false;
let hasStandaloneApiKeysTable = false;
let hasStandaloneKeyEncryptedCol = false;
let hasExternalOrdersTable = false;
let metaCache: Record<string, string> | null = null;
let subAdminsCache: SubAdminRecord[] | null = null;
let activityLogsCache: ActivityLogRecord[] | null = null;
let couponsCache: CouponRecord[] | null = null;
let ratingsCache: ServiceRatingRecord[] | null = null;
let managementSystemsCache: ManagementSystemRecord[] | null = null;
let systemIntegrationsCache: ManagementSystemIntegrationRecord[] | null = null;
let standaloneApiKeysCache: StandaloneApiKeyRecord[] | null = null;
let integrationSecretsCache: Record<string, string> | null = null;
let externalOrdersCache: ExternalOrderRecord[] | null = null;
let metaWriteQueue: Promise<void> = Promise.resolve();
let galleryWriteQueue: Promise<void> = Promise.resolve();
let subAdminWriteQueue: Promise<void> = Promise.resolve();
let activityLogWriteQueue: Promise<void> = Promise.resolve();
let couponWriteQueue: Promise<void> = Promise.resolve();
let ratingWriteQueue: Promise<void> = Promise.resolve();
let managementSystemsWriteQueue: Promise<void> = Promise.resolve();
let systemIntegrationsWriteQueue: Promise<void> = Promise.resolve();
let standaloneApiKeysWriteQueue: Promise<void> = Promise.resolve();
let integrationSecretsWriteQueue: Promise<void> = Promise.resolve();
let externalOrdersWriteQueue: Promise<void> = Promise.resolve();

const VALID_CATEGORIES = new Set<TemplateCategory>(['fashion', 'electronics', 'grocery', 'cosmetics']);
const META_OBJECT_PATH = 'app_meta.json';
const SUB_ADMINS_OBJECT_PATH = 'sub_admins_v1.json';
const ACTIVITY_LOGS_OBJECT_PATH = 'activity_logs_v1.json';
const COUPONS_OBJECT_PATH = 'coupons_v1.json';
const RATINGS_OBJECT_PATH = 'service_ratings_v1.json';
const MANAGEMENT_SYSTEMS_OBJECT_PATH = 'management_systems_v1.json';
const SYSTEM_INTEGRATIONS_OBJECT_PATH = 'management_system_integrations_v1.json';
const STANDALONE_API_KEYS_OBJECT_PATH = 'standalone_api_keys_v1.json';
const INTEGRATION_SECRETS_OBJECT_PATH = 'integration_secrets_v1.json';
const EXTERNAL_ORDERS_OBJECT_PATH = 'external_orders_v1.json';
const ACTIVITY_LOGS_MAX_BYTES = 420 * 1024;
const TEMPLATE_GALLERIES_META_KEY = 'template_galleries_v1';

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    Boolean(error.message && error.message.includes('Could not find the table'))
  );
}

function throwIfSupabaseError(
  error: { message: string; code?: string } | null | undefined,
  context: string
): void {
  if (!error) return;
  console.error(`[WebKino Supabase] ${context}:`, error.code || '', error.message);
  if (error.code === '23505') {
    throw new StoreError('Duplicate record conflict.', 'DUPLICATE');
  }
  throw new StoreError(`Database error during ${context}.`, 'DB_ERROR');
}

export function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string');
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeTemplateImages(primaryRaw: unknown, galleryRaw: unknown): string[] {
  const primary = typeof primaryRaw === 'string' ? primaryRaw.trim() : '';
  const fromGallery = parseStringArray(galleryRaw)
    .map((u) => u.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (u: string) => {
    if (!u || seen.has(u) || out.length >= MAX_TEMPLATE_IMAGES) return;
    seen.add(u);
    out.push(u);
  };
  if (primary) push(primary);
  for (const u of fromGallery) push(u);
  return out;
}

function formatTemplate(row: Record<string, unknown>, galleryOverride?: string[]): FormattedTemplate {
  const rowGallery = parseStringArray(row.image_urls);
  const imageUrls = normalizeTemplateImages(
    row.image_url,
    rowGallery.length > 0 ? rowGallery : galleryOverride
  );
  const primaryImage = imageUrls[0] || String(row.image_url || '');
  return {
    id: Number(row.id),
    slug: String(row.slug),
    category: String(row.category),
    name_en: String(row.name_en),
    name_bn: String(row.name_bn),
    tagline_en: String(row.tagline_en),
    tagline_bn: String(row.tagline_bn),
    description_en: String(row.description_en),
    description_bn: String(row.description_bn),
    price_code: Number(row.price_code),
    price_setup: Number(row.price_setup),
    tech_stack: parseStringArray(row.tech_stack),
    features_en: parseStringArray(row.features_en),
    features_bn: parseStringArray(row.features_bn),
    image_url: primaryImage,
    image_urls: imageUrls,
    accent_color: String(row.accent_color || '#1D4ED8'),
    live_demo_url: String(row.live_demo_url || ''),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function formatAdminTemplate(
  row: Record<string, unknown>,
  orderCount?: number,
  galleryOverride?: string[]
): FormattedAdminTemplate {
  return {
    ...formatTemplate(row, galleryOverride),
    github_repo: String(row.github_repo || ''),
    github_ref: String(row.github_ref || 'main'),
    order_count: orderCount !== undefined ? orderCount : Number(row.order_count || 0),
    is_deleted: Number(row.is_deleted || 0),
    deleted_at: row.deleted_at ? String(row.deleted_at) : null,
  };
}

function cacheSession(tokenHash: string, record: SessionRecord): void {
  if (sessionCache.size >= SESSION_CACHE_MAX) {
    const firstKey = sessionCache.keys().next().value;
    if (firstKey) sessionCache.delete(firstKey);
  }
  sessionCache.set(tokenHash, record);
}

function isValidTokenHash(tokenHash: string): boolean {
  return /^[a-f0-9]{64}$/.test(tokenHash);
}

async function detectOptionalSupabaseTables(): Promise<void> {
  if (!supabase) return;
  const [
    sessCheck,
    metaCheck,
    tplImgCheck,
    subAdminCheck,
    subAdminSessCheck,
    actLogCheck,
    couponsCheck,
    orderCouponCheck,
    ratingsCheck,
    mgmtSysCheck,
    sysIntegCheck,
    sysIntegEncCheck,
    standaloneKeysCheck,
    standaloneKeyEncCheck,
    extOrdersCheck,
  ] = await Promise.all([
    supabase.from('sessions').select('token_hash').limit(1),
    supabase.from('app_meta').select('key').limit(1),
    supabase.from('templates').select('image_urls').limit(1),
    supabase.from('sub_admins').select('id').limit(1),
    supabase.from('sub_admin_sessions').select('token_hash').limit(1),
    supabase.from('admin_activity_logs').select('id').limit(1),
    supabase.from('coupons').select('id').limit(1),
    supabase.from('orders').select('coupon_code, discount_percent, original_amount, discount_amount').limit(1),
    supabase.from('service_ratings').select('id').limit(1),
    supabase.from('management_systems').select('id').limit(1),
    supabase.from('management_system_integrations').select('management_system_id').limit(1),
    supabase.from('management_system_integrations').select('api_key_encrypted').limit(1),
    supabase.from('standalone_api_keys').select('id').limit(1),
    supabase.from('standalone_api_keys').select('api_key_encrypted').limit(1),
    supabase.from('external_orders').select('id').limit(1),
  ]);
  hasSessionsTable = !isMissingTableError(sessCheck.error) && !sessCheck.error;
  hasAppMetaTable = !isMissingTableError(metaCheck.error) && !metaCheck.error;
  hasTemplateImagesColumn = !tplImgCheck.error;
  hasSubAdminsTable = !isMissingTableError(subAdminCheck.error) && !subAdminCheck.error;
  hasSubAdminSessionsTable = !isMissingTableError(subAdminSessCheck.error) && !subAdminSessCheck.error;
  hasActivityLogsTable = !isMissingTableError(actLogCheck.error) && !actLogCheck.error;
  hasCouponsTable = !isMissingTableError(couponsCheck.error) && !couponsCheck.error;
  hasOrderCouponColumns = !orderCouponCheck.error;
  hasRatingsTable = !isMissingTableError(ratingsCheck.error) && !ratingsCheck.error;
  hasManagementSystemsTable = !isMissingTableError(mgmtSysCheck.error) && !mgmtSysCheck.error;
  hasSystemIntegrationsTable = !isMissingTableError(sysIntegCheck.error) && !sysIntegCheck.error;
  hasSystemIntegrationEncryptedCol = hasSystemIntegrationsTable && !sysIntegEncCheck.error;
  hasStandaloneApiKeysTable = !isMissingTableError(standaloneKeysCheck.error) && !standaloneKeysCheck.error;
  hasStandaloneKeyEncryptedCol = hasStandaloneApiKeysTable && !standaloneKeyEncCheck.error;
  hasExternalOrdersTable = !isMissingTableError(extOrdersCheck.error) && !extOrdersCheck.error;
}

async function loadMetaFromBucket(): Promise<Record<string, string>> {
  if (!supabase) return {};
  if (metaCache) return metaCache;
  const { data, error } = await supabase.storage.from(META_BUCKET).download(META_OBJECT_PATH);
  if (error || !data) {
    metaCache = {};
    return metaCache;
  }
  try {
    const text = await data.text();
    const parsed = JSON.parse(text);
    const out: Record<string, string> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'string') out[k] = v;
      }
    }
    metaCache = out;
    return out;
  } catch {
    metaCache = {};
    return {};
  }
}

async function migrateLocalSqliteToSupabase(): Promise<void> {
  if (!supabase) return;
  try {
    const alreadyMigrated = db
      .prepare("SELECT value FROM app_meta WHERE key = 'migrated_to_supabase_v1'")
      .get() as { value: string } | undefined;

    if (alreadyMigrated?.value === '1') {
      // Migration already ran; do not re-create deleted admin accounts from stale env vars on restart.
      return;
    }

    // 1. Migrate existing local SQLite users (preserving password hashes & admin role)
    const localUsers = db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users ORDER BY id ASC')
      .all() as Array<{
      id: number;
      name: string;
      email: string;
      password_hash: string;
      role: UserRole;
      created_at: string;
    }>;

    const { data: remoteUsers, error: remoteUsersErr } = await supabase
      .from('users')
      .select('id, email, role');
    throwIfSupabaseError(remoteUsersErr, 'check users during migration');

    const remoteEmailToId = new Map<string, number>();
    let hasRemoteAdmin = false;
    for (const u of remoteUsers || []) {
      remoteEmailToId.set(String(u.email).toLowerCase(), Number(u.id));
      if (u.role === 'admin') hasRemoteAdmin = true;
    }

    const localToRemoteUserId = new Map<number, number>();
    for (const lu of localUsers) {
      const normalizedEmail = String(lu.email).trim().toLowerCase();
      const existingRemoteId = remoteEmailToId.get(normalizedEmail);
      if (existingRemoteId !== undefined) {
        localToRemoteUserId.set(lu.id, existingRemoteId);
        continue;
      }
      const { data: inserted, error: insErr } = await supabase
        .from('users')
        .insert({
          name: lu.name,
          email: normalizedEmail,
          password_hash: lu.password_hash,
          role: lu.role === 'admin' ? 'admin' : 'customer',
        })
        .select('id')
        .single();
      if (!insErr && inserted) {
        const newId = Number(inserted.id);
        remoteEmailToId.set(normalizedEmail, newId);
        localToRemoteUserId.set(lu.id, newId);
        if (lu.role === 'admin') hasRemoteAdmin = true;
      } else if (insErr && insErr.code !== '23505') {
        console.warn('[WebKino Supabase] Could not migrate user:', normalizedEmail, insErr.message);
      }
    }

    // Bootstrap an admin from ADMIN_EMAIL / ADMIN_PASSWORD only when zero admin accounts exist yet,
    // so removing an old admin account stays permanent across restarts.
    const envAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const envAdminPassword = process.env.ADMIN_PASSWORD || '';
    if (!hasRemoteAdmin && envAdminEmail && envAdminPassword.length >= 4 && !remoteEmailToId.has(envAdminEmail)) {
      const { data: insertedAdmin, error: adminErr } = await supabase
        .from('users')
        .insert({
          name: 'WebKino Admin',
          email: envAdminEmail,
          password_hash: hashPassword(envAdminPassword),
          role: 'admin',
        })
        .select('id')
        .single();
      if (!adminErr && insertedAdmin) {
        remoteEmailToId.set(envAdminEmail, Number(insertedAdmin.id));
      }
    }

    // 2. Migrate any active local sessions so logged-in admin isn't unexpectedly signed out
    const localSessions = db
      .prepare('SELECT token_hash, user_id, expires_at FROM sessions WHERE expires_at > ?')
      .all(Date.now()) as Array<{ token_hash: string; user_id: number; expires_at: number }>;
    for (const ls of localSessions) {
      const mappedUserId = localToRemoteUserId.get(ls.user_id);
      if (mappedUserId && isValidTokenHash(ls.token_hash)) {
        await createSessionRecord(ls.token_hash, mappedUserId, ls.expires_at);
      }
    }

    // 3. Migrate any existing local templates that are not yet in Supabase (only once when local has them)
    const localTemplates = db
      .prepare('SELECT * FROM templates WHERE is_deleted = 0 ORDER BY id ASC')
      .all() as Array<Record<string, unknown>>;

    if (localTemplates.length > 0) {
      const { data: remoteTemplates, error: rtErr } = await supabase
        .from('templates')
        .select('id, slug');
      throwIfSupabaseError(rtErr, 'check templates during migration');
      const existingSlugs = new Set((remoteTemplates || []).map((t) => String(t.slug)));

      for (const lt of localTemplates) {
        const slug = String(lt.slug);
        if (existingSlugs.has(slug)) continue;
        const { error: tInsErr } = await supabase.from('templates').insert({
          slug,
          category: String(lt.category),
          name_en: String(lt.name_en),
          name_bn: String(lt.name_bn),
          tagline_en: String(lt.tagline_en),
          tagline_bn: String(lt.tagline_bn),
          description_en: String(lt.description_en),
          description_bn: String(lt.description_bn),
          price_code: Number(lt.price_code),
          price_setup: Number(lt.price_setup),
          tech_stack: parseStringArray(lt.tech_stack),
          features_en: parseStringArray(lt.features_en),
          features_bn: parseStringArray(lt.features_bn),
          image_url: String(lt.image_url),
          accent_color: String(lt.accent_color || '#1D4ED8'),
          live_demo_url: String(lt.live_demo_url || ''),
          github_repo: String(lt.github_repo || ''),
          github_ref: String(lt.github_ref || 'main'),
          is_deleted: 0,
        });
        if (tInsErr && tInsErr.code !== '23505') {
          console.warn('[WebKino Supabase] Could not migrate template:', slug, tInsErr.message);
        }
      }
    }

    // 4. Copy owner settings from local app_meta if not already set in Supabase
    const localMetaRows = db
      .prepare("SELECT key, value FROM app_meta WHERE key IN ('owner_name', 'owner_signature_url')")
      .all() as Array<{ key: string; value: string }>;
    const toCopy: Record<string, string> = {};
    for (const row of localMetaRows) {
      if (!row.value) continue;
      const existingVal = await getMeta(row.key);
      if (!existingVal) {
        toCopy[row.key] = row.value;
      }
    }
    if (Object.keys(toCopy).length > 0) {
      await setMetaEntries(toCopy);
    }

    db.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('migrated_to_supabase_v1', '1')"
    ).run();

    console.log(
      `[WebKino Supabase] Connected & ready (sessions=${hasSessionsTable ? 'table' : 'storage'}, app_meta=${hasAppMetaTable ? 'table' : 'storage'}, users=${remoteEmailToId.size}).`
    );
  } catch (err) {
    console.error(
      '[WebKino Supabase] Startup sync warning:',
      err instanceof Error ? err.message : err
    );
  }
}

export async function initStore(): Promise<void> {
  // Always skip SQLite demo seeding when Supabase is active so fresh container resets never inject demo rows
  initDatabase({ skipSeed: isSupabaseConfigured });
  if (!isSupabaseConfigured || !supabase) {
    return;
  }
  await ensureStorageBuckets();
  await detectOptionalSupabaseTables();
  await migrateLocalSqliteToSupabase();
}

export function getStorageMode(): 'supabase' | 'local' {
  return isSupabaseConfigured ? 'supabase' : 'local';
}

// --- App Meta / Settings ---
export async function getMeta(key: string): Promise<string | null> {
  if (!supabase) {
    const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? null;
  }

  if (hasAppMetaTable) {
    const { data, error } = await supabase
      .from('app_meta')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (!error) {
      return data ? String(data.value) : null;
    }
    if (isMissingTableError(error)) {
      hasAppMetaTable = false;
    } else {
      throwIfSupabaseError(error, 'read app_meta');
    }
  }

  const all = await loadMetaFromBucket();
  return key in all ? all[key] : null;
}

export async function setMetaEntries(entries: Record<string, string>): Promise<void> {
  const keys = Object.keys(entries);
  if (keys.length === 0) return;

  if (!supabase) {
    const stmt = db.prepare(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );
    const tx = db.transaction(() => {
      for (const k of keys) {
        stmt.run(k, entries[k]);
      }
    });
    tx();
    return;
  }

  if (hasAppMetaTable) {
    const rows = keys.map((k) => ({ key: k, value: entries[k] }));
    const { error } = await supabase.from('app_meta').upsert(rows, { onConflict: 'key' });
    if (!error) {
      return;
    }
    if (isMissingTableError(error)) {
      hasAppMetaTable = false;
    } else {
      throwIfSupabaseError(error, 'write app_meta');
    }
  }

  const client = supabase;
  const run = metaWriteQueue.then(async () => {
    const current = { ...(await loadMetaFromBucket()), ...entries };
    const payload = Buffer.from(JSON.stringify(current), 'utf8');
    const { error } = await client.storage.from(META_BUCKET).upload(META_OBJECT_PATH, payload, {
      contentType: 'application/json',
      upsert: true,
    });
    throwIfSupabaseError(error, 'save settings');
    metaCache = current;
  });
  metaWriteQueue = run.catch(() => {});
  await run;
}

async function loadTemplateGalleriesMap(): Promise<Record<string, string[]>> {
  const raw = await getMeta(TEMPLATE_GALLERIES_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!/^\d+$/.test(k)) continue;
      const list = parseStringArray(v)
        .map((u) => u.trim())
        .filter(Boolean)
        .slice(0, MAX_TEMPLATE_IMAGES);
      if (list.length > 0) out[k] = list;
    }
    return out;
  } catch {
    return {};
  }
}

async function setTemplateGalleryMeta(
  templateId: number,
  imageUrls: string[] | null
): Promise<void> {
  const run = galleryWriteQueue.then(async () => {
    const current = await loadTemplateGalleriesMap();
    const key = String(templateId);
    if (!imageUrls || imageUrls.length === 0) {
      if (!(key in current)) return;
      delete current[key];
    } else {
      current[key] = imageUrls.slice(0, MAX_TEMPLATE_IMAGES);
    }
    await setMetaEntries({ [TEMPLATE_GALLERIES_META_KEY]: JSON.stringify(current) });
  });
  galleryWriteQueue = run.catch(() => {});
  await run;
}

// --- Users ---
export async function getUserById(id: number): Promise<AuthUser | null> {
  if (!supabase) {
    const row = db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(id) as AuthUser | undefined;
    return row || null;
  }
  const { data, error } = await supabase
    .from('users')
    .select('id, name, email, role, created_at')
    .eq('id', id)
    .maybeSingle();
  throwIfSupabaseError(error, 'get user by id');
  if (!data) return null;
  return {
    id: Number(data.id),
    name: String(data.name),
    email: String(data.email),
    role: data.role === 'admin' ? 'admin' : 'customer',
    created_at: String(data.created_at),
  };
}

export async function getUserByEmail(email: string): Promise<UserWithPassword | null> {
  const normalized = email.trim().toLowerCase();
  if (!supabase) {
    const row = db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
      .get(normalized) as UserWithPassword | undefined;
    return row || null;
  }
  const { data, error } = await supabase
    .from('users')
    .select('id, name, email, password_hash, role, created_at')
    .eq('email', normalized)
    .maybeSingle();
  throwIfSupabaseError(error, 'get user by email');
  if (!data) return null;
  return {
    id: Number(data.id),
    name: String(data.name),
    email: String(data.email),
    password_hash: String(data.password_hash),
    role: data.role === 'admin' ? 'admin' : 'customer',
    created_at: String(data.created_at),
  };
}

export async function createUser(
  name: string,
  email: string,
  passwordHash: string,
  role: UserRole = 'customer'
): Promise<AuthUser> {
  const normalized = email.trim().toLowerCase();
  if (!supabase) {
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(name, normalized, passwordHash, role);
    const created = await getUserById(Number(info.lastInsertRowid));
    if (!created) throw new StoreError('Could not load created user.', 'DB_ERROR');
    return created;
  }
  const { data, error } = await supabase
    .from('users')
    .insert({ name, email: normalized, password_hash: passwordHash, role })
    .select('id, name, email, role, created_at')
    .single();
  throwIfSupabaseError(error, 'create user');
  if (!data) throw new StoreError('Could not load created user.', 'DB_ERROR');
  return {
    id: Number(data.id),
    name: String(data.name),
    email: String(data.email),
    role: data.role === 'admin' ? 'admin' : 'customer',
    created_at: String(data.created_at),
  };
}

// --- Sessions ---
function toSubAdminAuthUser(sa: SubAdminRecord): AuthUser {
  return {
    id: 0,
    sub_admin_id: sa.id,
    user_id: sa.user_id,
    name: sa.name,
    email: sa.user_id,
    role: 'sub_admin',
    is_active: sa.is_active,
    created_at: sa.created_at,
  };
}

export async function createSessionRecord(
  tokenHash: string,
  userId: number,
  expiresAt: number
): Promise<void> {
  if (!isValidTokenHash(tokenHash)) return;

  if (!supabase) {
    db.prepare(
      `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)
       ON CONFLICT(token_hash) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at`
    ).run(tokenHash, userId, expiresAt);
    return;
  }

  cacheSession(tokenHash, { actor_type: 'user', user_id: userId, expires_at: expiresAt });

  if (hasSessionsTable) {
    const { error } = await supabase
      .from('sessions')
      .upsert({ token_hash: tokenHash, user_id: userId, expires_at: expiresAt }, { onConflict: 'token_hash' });
    if (!error) return;
    if (isMissingTableError(error)) {
      hasSessionsTable = false;
    } else {
      throwIfSupabaseError(error, 'create session');
    }
  }

  const payload = Buffer.from(
    JSON.stringify({ actor_type: 'user', user_id: userId, expires_at: expiresAt }),
    'utf8'
  );
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(`sessions/${tokenHash}.json`, payload, {
      contentType: 'application/json',
      upsert: true,
    });
  if (error) {
    console.warn('[WebKino Supabase] Could not persist session to storage:', error.message);
  }
}

export async function createSubAdminSessionRecord(
  tokenHash: string,
  subAdminId: string,
  authVersion: number,
  expiresAt: number
): Promise<void> {
  if (!isValidTokenHash(tokenHash)) return;

  if (!supabase) {
    db.prepare(
      `INSERT INTO sub_admin_sessions (token_hash, sub_admin_id, auth_version, expires_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(token_hash) DO UPDATE SET
         sub_admin_id = excluded.sub_admin_id,
         auth_version = excluded.auth_version,
         expires_at = excluded.expires_at`
    ).run(tokenHash, subAdminId, authVersion, expiresAt);
    return;
  }

  cacheSession(tokenHash, {
    actor_type: 'sub_admin',
    sub_admin_id: subAdminId,
    auth_version: authVersion,
    expires_at: expiresAt,
  });

  if (hasSubAdminSessionsTable) {
    const { error } = await supabase.from('sub_admin_sessions').upsert(
      {
        token_hash: tokenHash,
        sub_admin_id: subAdminId,
        auth_version: authVersion,
        expires_at: expiresAt,
      },
      { onConflict: 'token_hash' }
    );
    if (!error) return;
    if (isMissingTableError(error)) {
      hasSubAdminSessionsTable = false;
    } else {
      throwIfSupabaseError(error, 'create sub-admin session');
    }
  }

  const payload = Buffer.from(
    JSON.stringify({
      actor_type: 'sub_admin',
      sub_admin_id: subAdminId,
      auth_version: authVersion,
      expires_at: expiresAt,
    }),
    'utf8'
  );
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(`sessions/${tokenHash}.json`, payload, {
      contentType: 'application/json',
      upsert: true,
    });
  if (error) {
    console.warn('[WebKino Supabase] Could not persist sub-admin session to storage:', error.message);
  }
}

export async function getSessionUserByHash(tokenHash: string): Promise<AuthUser | null> {
  if (!isValidTokenHash(tokenHash)) return null;

  if (!supabase) {
    const row = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as (AuthUser & { expires_at: number }) | undefined;
    if (row) {
      if (row.expires_at < Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
        return null;
      }
      return {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        created_at: row.created_at,
      };
    }

    const saRow = db
      .prepare(
        `SELECT sa.id, sa.name, sa.user_id, sa.firebase_uid, sa.firebase_email, sa.is_active,
                sa.auth_version, sa.created_by_id, sa.created_by_name, sa.last_login_at,
                sa.created_at, sa.updated_at, s.auth_version as sess_auth_version, s.expires_at
         FROM sub_admin_sessions s
         JOIN sub_admins sa ON sa.id = s.sub_admin_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as
      | (Record<string, unknown> & { sess_auth_version: number; expires_at: number })
      | undefined;
    if (!saRow) return null;
    if (
      saRow.expires_at < Date.now() ||
      Number(saRow.is_active) !== 1 ||
      Number(saRow.sess_auth_version) !== Number(saRow.auth_version)
    ) {
      db.prepare('DELETE FROM sub_admin_sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    return toSubAdminAuthUser(formatSubAdminRow(saRow));
  }

  let session = sessionCache.get(tokenHash) || null;

  if (!session) {
    if (hasSessionsTable) {
      const { data, error } = await supabase
        .from('sessions')
        .select('user_id, expires_at')
        .eq('token_hash', tokenHash)
        .maybeSingle();
      if (!error && data) {
        session = {
          actor_type: 'user',
          user_id: Number(data.user_id),
          expires_at: Number(data.expires_at),
        };
        cacheSession(tokenHash, session);
      } else if (isMissingTableError(error)) {
        hasSessionsTable = false;
      }
    }

    if (!session && hasSubAdminSessionsTable) {
      const { data, error } = await supabase
        .from('sub_admin_sessions')
        .select('sub_admin_id, auth_version, expires_at')
        .eq('token_hash', tokenHash)
        .maybeSingle();
      if (!error && data) {
        session = {
          actor_type: 'sub_admin',
          sub_admin_id: String(data.sub_admin_id),
          auth_version: Number(data.auth_version || 1),
          expires_at: Number(data.expires_at),
        };
        cacheSession(tokenHash, session);
      } else if (isMissingTableError(error)) {
        hasSubAdminSessionsTable = false;
      }
    }

    if (!session && (!hasSessionsTable || !hasSubAdminSessionsTable)) {
      const { data, error } = await supabase.storage
        .from(META_BUCKET)
        .download(`sessions/${tokenHash}.json`);
      if (!error && data) {
        try {
          const parsed = JSON.parse(await data.text()) as Record<string, unknown>;
          if (
            parsed.actor_type === 'sub_admin' &&
            typeof parsed.sub_admin_id === 'string' &&
            typeof parsed.expires_at === 'number'
          ) {
            session = {
              actor_type: 'sub_admin',
              sub_admin_id: parsed.sub_admin_id,
              auth_version: typeof parsed.auth_version === 'number' ? parsed.auth_version : 1,
              expires_at: parsed.expires_at,
            };
            cacheSession(tokenHash, session);
          } else if (typeof parsed.user_id === 'number' && typeof parsed.expires_at === 'number') {
            session = {
              actor_type: 'user',
              user_id: parsed.user_id,
              expires_at: parsed.expires_at,
            };
            cacheSession(tokenHash, session);
          }
        } catch {
          // ignore malformed session blob
        }
      }
    }
  }

  if (!session) return null;
  if (session.expires_at < Date.now()) {
    await deleteSessionRecord(tokenHash);
    return null;
  }

  if (session.actor_type === 'sub_admin') {
    const sa = await getSubAdminById(session.sub_admin_id);
    if (!sa || !sa.is_active || sa.auth_version !== session.auth_version) {
      await deleteSessionRecord(tokenHash);
      return null;
    }
    return toSubAdminAuthUser(sa);
  }

  return getUserById(session.user_id);
}

export async function deleteSessionRecord(tokenHash: string): Promise<void> {
  if (!isValidTokenHash(tokenHash)) return;
  sessionCache.delete(tokenHash);

  if (!supabase) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    db.prepare('DELETE FROM sub_admin_sessions WHERE token_hash = ?').run(tokenHash);
    return;
  }

  const tasks: Array<PromiseLike<unknown>> = [];
  if (hasSessionsTable) {
    tasks.push(
      supabase
        .from('sessions')
        .delete()
        .eq('token_hash', tokenHash)
        .then(({ error }) => {
          if (isMissingTableError(error)) hasSessionsTable = false;
        })
    );
  }
  if (hasSubAdminSessionsTable) {
    tasks.push(
      supabase
        .from('sub_admin_sessions')
        .delete()
        .eq('token_hash', tokenHash)
        .then(({ error }) => {
          if (isMissingTableError(error)) hasSubAdminSessionsTable = false;
        })
    );
  }
  if (!hasSessionsTable || !hasSubAdminSessionsTable) {
    tasks.push(
      supabase.storage.from(META_BUCKET).remove([`sessions/${tokenHash}.json`]).catch(() => {})
    );
  }
  await Promise.all(tasks);
}

export async function deleteSessionsForSubAdmin(subAdminId: string): Promise<void> {
  for (const [tokenHash, rec] of sessionCache.entries()) {
    if (rec.actor_type === 'sub_admin' && rec.sub_admin_id === subAdminId) {
      sessionCache.delete(tokenHash);
    }
  }

  if (!supabase) {
    db.prepare('DELETE FROM sub_admin_sessions WHERE sub_admin_id = ?').run(subAdminId);
    return;
  }

  if (hasSubAdminSessionsTable) {
    const { error } = await supabase
      .from('sub_admin_sessions')
      .delete()
      .eq('sub_admin_id', subAdminId);
    if (isMissingTableError(error)) {
      hasSubAdminSessionsTable = false;
    }
  }
}

// --- Templates ---
export async function listPublicTemplates(
  category?: string,
  q?: string
): Promise<FormattedTemplate[]> {
  let items: FormattedTemplate[];

  if (!supabase) {
    let sql = 'SELECT * FROM templates WHERE is_deleted = 0';
    const params: string[] = [];
    if (category && category !== 'all' && VALID_CATEGORIES.has(category as TemplateCategory)) {
      sql += ' AND category = ?';
      params.push(category);
    }
    sql += ' ORDER BY id ASC';
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    items = rows.map((row) => formatTemplate(row));
  } else {
    let query = supabase.from('templates').select('*').eq('is_deleted', 0).order('id', { ascending: true });
    if (category && category !== 'all' && VALID_CATEGORIES.has(category as TemplateCategory)) {
      query = query.eq('category', category);
    }
    const { data, error } = await query;
    throwIfSupabaseError(error, 'list templates');
    const galleries = hasTemplateImagesColumn ? {} : await loadTemplateGalleriesMap();
    items = (data || []).map((row) =>
      formatTemplate(row as Record<string, unknown>, galleries[String(row.id)])
    );
  }

  const term = (q || '').trim().toLowerCase();
  if (term) {
    items = items.filter(
      (t) =>
        t.name_en.toLowerCase().includes(term) ||
        t.name_bn.toLowerCase().includes(term) ||
        t.tagline_en.toLowerCase().includes(term) ||
        t.tagline_bn.toLowerCase().includes(term) ||
        t.category.toLowerCase().includes(term) ||
        t.tech_stack.some((s) => s.toLowerCase().includes(term))
    );
  }

  return items;
}

export async function getPublicTemplateBySlug(slug: string): Promise<FormattedTemplate | null> {
  const normalized = slug.trim().toLowerCase();
  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM templates WHERE slug = ? AND is_deleted = 0')
      .get(normalized) as Record<string, unknown> | undefined;
    return row ? formatTemplate(row) : null;
  }
  const { data, error } = await supabase
    .from('templates')
    .select('*')
    .eq('slug', normalized)
    .eq('is_deleted', 0)
    .maybeSingle();
  throwIfSupabaseError(error, 'get template by slug');
  if (!data) return null;
  const galleries = hasTemplateImagesColumn ? {} : await loadTemplateGalleriesMap();
  return formatTemplate(data as Record<string, unknown>, galleries[String(data.id)]);
}

export async function getRawTemplateById(id: number): Promise<Record<string, unknown> | null> {
  if (!supabase) {
    const row = db.prepare('SELECT * FROM templates WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row || null;
  }
  const { data, error } = await supabase.from('templates').select('*').eq('id', id).maybeSingle();
  throwIfSupabaseError(error, 'get template by id');
  if (!data) return null;
  const record = data as Record<string, unknown>;
  if (!hasTemplateImagesColumn) {
    const galleries = await loadTemplateGalleriesMap();
    record.image_urls = normalizeTemplateImages(record.image_url, galleries[String(record.id)]);
  }
  return record;
}

export async function templateSlugExists(slug: string): Promise<boolean> {
  if (!supabase) {
    return Boolean(db.prepare('SELECT id FROM templates WHERE slug = ?').get(slug));
  }
  const { data, error } = await supabase
    .from('templates')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  throwIfSupabaseError(error, 'check template slug');
  return Boolean(data);
}

export async function createTemplate(input: TemplateInput): Promise<FormattedAdminTemplate> {
  const normalizedImages = normalizeTemplateImages(input.image_url, input.image_urls);
  const primaryImage = normalizedImages[0] || input.image_url;

  if (!supabase) {
    const info = db
      .prepare(
        `INSERT INTO templates (
          slug, category, name_en, name_bn, tagline_en, tagline_bn,
          description_en, description_bn, price_code, price_setup,
          tech_stack, features_en, features_bn, image_url, image_urls, accent_color,
          live_demo_url, github_repo, github_ref
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.slug,
        input.category,
        input.name_en,
        input.name_bn,
        input.tagline_en,
        input.tagline_bn,
        input.description_en,
        input.description_bn,
        input.price_code,
        input.price_setup,
        JSON.stringify(input.tech_stack),
        JSON.stringify(input.features_en),
        JSON.stringify(input.features_bn),
        primaryImage,
        JSON.stringify(normalizedImages),
        input.accent_color,
        input.live_demo_url,
        input.github_repo,
        input.github_ref
      );
    const created = db
      .prepare('SELECT * FROM templates WHERE id = ?')
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    return formatAdminTemplate(created, 0, normalizedImages);
  }

  const insertPayload: Record<string, unknown> = {
    slug: input.slug,
    category: input.category,
    name_en: input.name_en,
    name_bn: input.name_bn,
    tagline_en: input.tagline_en,
    tagline_bn: input.tagline_bn,
    description_en: input.description_en,
    description_bn: input.description_bn,
    price_code: input.price_code,
    price_setup: input.price_setup,
    tech_stack: input.tech_stack,
    features_en: input.features_en,
    features_bn: input.features_bn,
    image_url: primaryImage,
    accent_color: input.accent_color,
    live_demo_url: input.live_demo_url,
    github_repo: input.github_repo,
    github_ref: input.github_ref,
    is_deleted: 0,
  };
  if (hasTemplateImagesColumn) {
    insertPayload.image_urls = normalizedImages;
  }

  const { data, error } = await supabase
    .from('templates')
    .insert(insertPayload)
    .select('*')
    .single();
  throwIfSupabaseError(error, 'create template');
  const createdRow = data as Record<string, unknown>;
  if (!hasTemplateImagesColumn) {
    await setTemplateGalleryMeta(Number(createdRow.id), normalizedImages);
  }
  return formatAdminTemplate(createdRow, 0, normalizedImages);
}

export async function updateTemplate(
  id: number,
  input: TemplateUpdateInput
): Promise<FormattedAdminTemplate | null> {
  const normalizedImages = normalizeTemplateImages(input.image_url, input.image_urls);
  const primaryImage = normalizedImages[0] || input.image_url;

  if (!supabase) {
    db.prepare(
      `UPDATE templates
       SET category = ?, name_en = ?, name_bn = ?, tagline_en = ?, tagline_bn = ?,
           description_en = ?, description_bn = ?, price_code = ?, price_setup = ?,
           tech_stack = ?, features_en = ?, features_bn = ?, image_url = ?, image_urls = ?,
           live_demo_url = ?, github_repo = ?, github_ref = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      input.category,
      input.name_en,
      input.name_bn,
      input.tagline_en,
      input.tagline_bn,
      input.description_en,
      input.description_bn,
      input.price_code,
      input.price_setup,
      JSON.stringify(input.tech_stack),
      JSON.stringify(input.features_en),
      JSON.stringify(input.features_bn),
      primaryImage,
      JSON.stringify(normalizedImages),
      input.live_demo_url,
      input.github_repo,
      input.github_ref,
      id
    );
    const updated = db.prepare('SELECT * FROM templates WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return updated ? formatAdminTemplate(updated, undefined, normalizedImages) : null;
  }

  const updatePayload: Record<string, unknown> = {
    category: input.category,
    name_en: input.name_en,
    name_bn: input.name_bn,
    tagline_en: input.tagline_en,
    tagline_bn: input.tagline_bn,
    description_en: input.description_en,
    description_bn: input.description_bn,
    price_code: input.price_code,
    price_setup: input.price_setup,
    tech_stack: input.tech_stack,
    features_en: input.features_en,
    features_bn: input.features_bn,
    image_url: primaryImage,
    live_demo_url: input.live_demo_url,
    github_repo: input.github_repo,
    github_ref: input.github_ref,
    updated_at: new Date().toISOString(),
  };
  if (hasTemplateImagesColumn) {
    updatePayload.image_urls = normalizedImages;
  }

  const { data, error } = await supabase
    .from('templates')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  throwIfSupabaseError(error, 'update template');
  if (!data) return null;
  if (!hasTemplateImagesColumn) {
    await setTemplateGalleryMeta(id, normalizedImages);
  }
  return formatAdminTemplate(data as Record<string, unknown>, undefined, normalizedImages);
}

export async function deleteTemplate(id: number): Promise<{ orderCount: number } | null> {
  if (!supabase) {
    const existing = db
      .prepare('SELECT id, slug, name_en, name_bn FROM templates WHERE id = ?')
      .get(id) as { id: number; slug: string; name_en: string; name_bn: string } | undefined;
    if (!existing) return null;

    const deleteTx = db.transaction(() => {
      const usedInOrder = db
        .prepare('SELECT COUNT(*) as count FROM orders WHERE template_id = ?')
        .get(id) as { count: number };

      if (usedInOrder.count > 0) {
        db.prepare(
          `INSERT INTO deleted_template_notices (slug, name_en, name_bn, order_count)
           VALUES (?, ?, ?, ?)`
        ).run(existing.slug, existing.name_en, existing.name_bn || existing.name_en, usedInOrder.count);
        db.prepare('DELETE FROM orders WHERE template_id = ?').run(id);
      }

      db.prepare('DELETE FROM templates WHERE id = ?').run(id);
      return usedInOrder.count;
    });

    return { orderCount: deleteTx() };
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('templates')
    .select('id, slug, name_en, name_bn')
    .eq('id', id)
    .maybeSingle();
  throwIfSupabaseError(fetchErr, 'find template for deletion');
  if (!existing) return null;

  const { data: linkedOrders, error: ordersErr } = await supabase
    .from('orders')
    .select('id')
    .eq('template_id', id);
  throwIfSupabaseError(ordersErr, 'check linked orders');

  const orderIds = (linkedOrders || []).map((o) => Number(o.id));
  if (orderIds.length > 0) {
    const { error: noticeErr } = await supabase.from('deleted_template_notices').insert({
      slug: String(existing.slug),
      name_en: String(existing.name_en),
      name_bn: String(existing.name_bn || existing.name_en),
      order_count: orderIds.length,
    });
    throwIfSupabaseError(noticeErr, 'record deleted template notice');

    // Clear order_id on linked tickets in case FK is NO ACTION
    const { error: ticketErr } = await supabase
      .from('tickets')
      .update({ order_id: null })
      .in('order_id', orderIds);
    throwIfSupabaseError(ticketErr, 'unlink tickets from deleted orders');

    const { error: delOrdersErr } = await supabase.from('orders').delete().eq('template_id', id);
    throwIfSupabaseError(delOrdersErr, 'delete linked orders');
  }

  const { error: delTplErr } = await supabase.from('templates').delete().eq('id', id);
  throwIfSupabaseError(delTplErr, 'delete template');
  if (!hasTemplateImagesColumn) {
    await setTemplateGalleryMeta(id, null).catch(() => {});
  }
  return { orderCount: orderIds.length };
}

export async function dismissDeletedNotice(id: number): Promise<void> {
  if (!supabase) {
    db.prepare('DELETE FROM deleted_template_notices WHERE id = ?').run(id);
    return;
  }
  const { error } = await supabase.from('deleted_template_notices').delete().eq('id', id);
  throwIfSupabaseError(error, 'dismiss deleted notice');
}

// --- Uploads ---
export async function saveUploadedImage(
  filename: string,
  buffer: Buffer,
  mime: string
): Promise<string> {
  if (supabase) {
    const { error } = await supabase.storage.from(UPLOADS_BUCKET).upload(filename, buffer, {
      contentType: mime,
      upsert: false,
      cacheControl: '31536000',
    });
    throwIfSupabaseError(error, 'upload image to storage');
    const publicUrl = getPublicUploadUrl(filename);
    if (!publicUrl) {
      throw new StoreError('Could not obtain public URL for uploaded image.', 'STORAGE_ERROR');
    }
    return publicUrl;
  }

  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new StoreError('Invalid upload path.', 'BAD_PATH');
  }
  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${filename}`;
}

export function getRemoteUploadUrl(filename: string): string | null {
  return getPublicUploadUrl(filename);
}

// --- Orders ---
async function enrichOrderWithTemplate(
  order: Record<string, unknown>
): Promise<Record<string, unknown> | null> {
  if (!supabase) return order;
  const tpl = await getRawTemplateById(Number(order.template_id));
  if (!tpl) return null;
  return {
    ...order,
    template_slug: String(tpl.slug),
    template_name_en: String(tpl.name_en),
    template_name_bn: String(tpl.name_bn),
    template_category: String(tpl.category),
    template_image_url: String(tpl.image_url),
  };
}

const ORDER_NAME_TAG_REGEX = /^\[Name:\s*([^\]]{1,120})\]\s*/i;

function encodeOrderCustomerNotes(customerName: string | undefined, notes: string): string {
  const cleanName = (customerName || '')
    .replace(/[\[\]\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  const cleanNotes = (notes || '').trim().slice(0, 500);
  if (!cleanName) return cleanNotes;
  return cleanNotes ? `[Name: ${cleanName}] ${cleanNotes}` : `[Name: ${cleanName}]`;
}

function applyOrderCustomerName<T extends Record<string, unknown>>(
  order: T,
  fallbackName?: string
): T {
  const rawNotes = typeof order.customer_notes === 'string' ? order.customer_notes : '';
  const match = rawNotes.match(ORDER_NAME_TAG_REGEX);
  if (!match) {
    if (fallbackName !== undefined && !order.customer_name) {
      return { ...order, customer_name: fallbackName };
    }
    return order;
  }
  const extractedName = match[1].trim();
  const strippedNotes = rawNotes.slice(match[0].length).trim();
  return {
    ...order,
    customer_name: extractedName || fallbackName || String(order.customer_name || ''),
    customer_notes: strippedNotes,
  };
}

export async function listOrdersByUser(userId: number): Promise<Array<Record<string, unknown>>> {
  if (!supabase) {
    return (
      db
        .prepare(
          `SELECT o.*, t.slug as template_slug, t.name_en as template_name_en,
                  t.name_bn as template_name_bn, t.category as template_category,
                  t.image_url as template_image_url
           FROM orders o
           JOIN templates t ON t.id = o.template_id
           WHERE o.user_id = ? AND t.is_deleted = 0
           ORDER BY o.id DESC`
        )
        .all(userId) as Array<Record<string, unknown>>
    ).map((row) => applyOrderCustomerName(row));
  }

  const { data: orders, error: ordErr } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('id', { ascending: false });
  throwIfSupabaseError(ordErr, 'list user orders');
  if (!orders || orders.length === 0) return [];

  const templateIds = Array.from(new Set(orders.map((o) => Number(o.template_id))));
  const { data: templates, error: tplErr } = await supabase
    .from('templates')
    .select('id, slug, name_en, name_bn, category, image_url, is_deleted')
    .in('id', templateIds)
    .eq('is_deleted', 0);
  throwIfSupabaseError(tplErr, 'load templates for orders');

  const tplMap = new Map<number, Record<string, unknown>>();
  for (const t of templates || []) {
    tplMap.set(Number(t.id), t as Record<string, unknown>);
  }

  const enriched: Array<Record<string, unknown>> = [];
  for (const o of orders) {
    const t = tplMap.get(Number(o.template_id));
    if (!t) continue;
    enriched.push(
      applyOrderCustomerName({
        ...o,
        template_slug: String(t.slug),
        template_name_en: String(t.name_en),
        template_name_bn: String(t.name_bn),
        template_category: String(t.category),
        template_image_url: String(t.image_url),
      })
    );
  }
  return enriched;
}

export async function createOrder(input: {
  orderCode: string;
  userId: number;
  templateId: number;
  packageType: PackageType;
  amount: number;
  originalAmount?: number;
  discountAmount?: number;
  discountPercent?: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  customerName?: string;
  senderNumber: string;
  trxId: string;
  whatsappNumber: string;
  customerNotes: string;
}): Promise<Record<string, unknown>> {
  const couponCode = (input.couponCode || '').trim().toUpperCase();
  const discountPercent = Math.max(0, Math.min(100, Math.round(input.discountPercent || 0)));
  const originalAmount = input.originalAmount ?? input.amount;
  const discountAmount = Math.max(0, Math.round(input.discountAmount || 0));
  const encodedNotes = encodeOrderCustomerNotes(input.customerName, input.customerNotes);

  if (!supabase) {
    const info = db
      .prepare(
        `INSERT INTO orders (
          order_code, user_id, template_id, package_type, amount,
          original_amount, discount_amount, discount_percent, coupon_code,
          payment_method, sender_number, trx_id, whatsapp_number, customer_notes, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(
        input.orderCode,
        input.userId,
        input.templateId,
        input.packageType,
        input.amount,
        originalAmount,
        discountAmount,
        discountPercent,
        couponCode,
        input.paymentMethod,
        input.senderNumber,
        input.trxId,
        input.whatsappNumber,
        encodedNotes
      );
    const createdRow = db
      .prepare(
        `SELECT o.*, t.slug as template_slug, t.name_en as template_name_en,
                t.name_bn as template_name_bn, t.category as template_category,
                t.image_url as template_image_url
         FROM orders o
         JOIN templates t ON t.id = o.template_id
         WHERE o.id = ?`
      )
      .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
    return applyOrderCustomerName(createdRow);
  }

  const baseNotes =
    couponCode && !hasOrderCouponColumns
      ? `[Coupon: ${couponCode} · ${discountPercent}% off · Saved ৳${discountAmount}] ${input.customerNotes}`.trim().slice(0, 500)
      : input.customerNotes;
  const insertPayload: Record<string, unknown> = {
    order_code: input.orderCode,
    user_id: input.userId,
    template_id: input.templateId,
    package_type: input.packageType,
    amount: input.amount,
    payment_method: input.paymentMethod,
    sender_number: input.senderNumber,
    trx_id: input.trxId,
    whatsapp_number: input.whatsappNumber,
    customer_notes: encodeOrderCustomerNotes(input.customerName, baseNotes).slice(0, 600),
    status: 'pending',
  };
  if (hasOrderCouponColumns) {
    insertPayload.original_amount = originalAmount;
    insertPayload.discount_amount = discountAmount;
    insertPayload.discount_percent = discountPercent;
    insertPayload.coupon_code = couponCode;
  }

  const { data, error } = await supabase
    .from('orders')
    .insert(insertPayload)
    .select('*')
    .single();
  throwIfSupabaseError(error, 'create order');
  const enriched = await enrichOrderWithTemplate(data as Record<string, unknown>);
  return applyOrderCustomerName(enriched || (data as Record<string, unknown>));
}

export async function getOrderForSetup(orderId: number): Promise<{
  id: number;
  user_id: number;
  package_type: string;
  status: OrderStatus;
  is_deleted: number;
} | null> {
  if (!supabase) {
    const row = db
      .prepare(
        `SELECT o.id, o.user_id, o.package_type, o.status, t.is_deleted
         FROM orders o
         JOIN templates t ON t.id = o.template_id
         WHERE o.id = ?`
      )
      .get(orderId) as
      | { id: number; user_id: number; package_type: string; status: OrderStatus; is_deleted: number }
      | undefined;
    return row || null;
  }

  const { data: order, error } = await supabase
    .from('orders')
    .select('id, user_id, template_id, package_type, status')
    .eq('id', orderId)
    .maybeSingle();
  throwIfSupabaseError(error, 'get order for setup');
  if (!order) return null;

  const tpl = await getRawTemplateById(Number(order.template_id));
  if (!tpl) return null;

  return {
    id: Number(order.id),
    user_id: Number(order.user_id),
    package_type: String(order.package_type),
    status: String(order.status) as OrderStatus,
    is_deleted: Number(tpl.is_deleted || 0),
  };
}

export async function updateOrderSetup(
  orderId: number,
  input: { storeName: string; logoUrl: string; domainInfo: string; contactInfo: string }
): Promise<Record<string, unknown> | null> {
  if (!supabase) {
    db.prepare(
      `UPDATE orders
       SET setup_store_name = ?, setup_logo_url = ?, setup_domain_info = ?,
           setup_contact_info = ?, setup_submitted_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(input.storeName, input.logoUrl, input.domainInfo, input.contactInfo, orderId);

    return (
      (db
        .prepare(
          `SELECT o.*, t.slug as template_slug, t.name_en as template_name_en,
                  t.name_bn as template_name_bn, t.category as template_category,
                  t.image_url as template_image_url
           FROM orders o
           JOIN templates t ON t.id = o.template_id
           WHERE o.id = ?`
        )
        .get(orderId) as Record<string, unknown> | undefined) || null
    );
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('orders')
    .update({
      setup_store_name: input.storeName,
      setup_logo_url: input.logoUrl,
      setup_domain_info: input.domainInfo,
      setup_contact_info: input.contactInfo,
      setup_submitted_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', orderId)
    .select('*')
    .maybeSingle();
  throwIfSupabaseError(error, 'update order setup');
  if (!data) return null;
  return enrichOrderWithTemplate(data as Record<string, unknown>);
}

export async function getOrderForDownload(orderId: number): Promise<Record<string, unknown> | null> {
  if (!supabase) {
    return (
      (db
        .prepare(
          `SELECT o.*, u.name as buyer_name, u.email as buyer_email,
                  t.slug, t.name_en, t.name_bn, t.category, t.tagline_en,
                  t.tech_stack, t.features_en, t.accent_color,
                  t.github_repo, t.github_ref, t.is_deleted
           FROM orders o
           JOIN users u ON u.id = o.user_id
           JOIN templates t ON t.id = o.template_id
           WHERE o.id = ?`
        )
        .get(orderId) as Record<string, unknown> | undefined) || null
    );
  }

  const { data: order, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();
  throwIfSupabaseError(error, 'get order for download');
  if (!order) return null;

  const [buyer, tpl] = await Promise.all([
    getUserById(Number(order.user_id)),
    getRawTemplateById(Number(order.template_id)),
  ]);
  if (!buyer || !tpl) return null;

  return {
    ...order,
    buyer_name: buyer.name,
    buyer_email: buyer.email,
    slug: String(tpl.slug),
    name_en: String(tpl.name_en),
    name_bn: String(tpl.name_bn),
    category: String(tpl.category),
    tagline_en: String(tpl.tagline_en),
    tech_stack: tpl.tech_stack,
    features_en: tpl.features_en,
    accent_color: String(tpl.accent_color || '#1D4ED8'),
    github_repo: String(tpl.github_repo || ''),
    github_ref: String(tpl.github_ref || 'main'),
    is_deleted: Number(tpl.is_deleted || 0),
  };
}

export async function consumeOrderDownload(
  orderId: number,
  generateKey: () => string,
  preferredLicenseKey: string
): Promise<boolean> {
  if (!supabase) {
    const tx = db.transaction(() => {
      const fresh = db
        .prepare('SELECT license_key FROM orders WHERE id = ?')
        .get(orderId) as { license_key: string | null } | undefined;
      if (!fresh) return false;
      const nextKey = fresh.license_key || preferredLicenseKey || generateKey();
      db.prepare(
        `UPDATE orders
         SET download_count = download_count + 1,
             license_key = ?,
             status = CASE WHEN status = 'verified' THEN 'delivered' ELSE status END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(nextKey, orderId);
      return true;
    });
    return tx();
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: fresh, error } = await supabase
      .from('orders')
      .select('download_count, license_key, status')
      .eq('id', orderId)
      .maybeSingle();
    throwIfSupabaseError(error, 'check order before download');
    if (!fresh) return false;

    const count = Number(fresh.download_count || 0);
    const nextKey = (fresh.license_key as string | null) || preferredLicenseKey || generateKey();
    const nextStatus = fresh.status === 'verified' ? 'delivered' : String(fresh.status);
    let query = supabase
      .from('orders')
      .update({
        download_count: count + 1,
        license_key: nextKey,
        status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderId);
    if (attempt < 4) {
      query = query.eq('download_count', count);
    }
    const { data: updated, error: updErr } = await query.select('id');
    throwIfSupabaseError(updErr, 'increment order download count');
    if (updated && updated.length > 0) return true;
  }
  return false;
}

export async function getOrderForAdminUpdate(orderId: number): Promise<{
  id: number;
  order_code: string;
  status: OrderStatus;
  admin_notes: string;
  license_key: string | null;
  download_count: number;
  amount: number;
  slug: string;
  template_name_en: string;
  template_name_bn: string;
  customer_name: string;
} | null> {
  if (!supabase) {
    const row = db
      .prepare(
        `SELECT o.id, o.order_code, o.status, o.admin_notes, o.license_key, o.download_count,
                o.amount, o.customer_notes, t.slug, t.name_en as template_name_en, t.name_bn as template_name_bn,
                u.name as customer_name
         FROM orders o
         JOIN templates t ON t.id = o.template_id
         JOIN users u ON u.id = o.user_id
         WHERE o.id = ?`
      )
      .get(orderId) as
      | {
          id: number;
          order_code: string;
          status: OrderStatus;
          admin_notes: string | null;
          license_key: string | null;
          download_count: number;
          amount: number;
          customer_notes: string | null;
          slug: string;
          template_name_en: string;
          template_name_bn: string;
          customer_name: string;
        }
      | undefined;
    if (!row) return null;
    const named = applyOrderCustomerName(
      row as unknown as Record<string, unknown>,
      row.customer_name
    );
    return {
      ...row,
      admin_notes: String(row.admin_notes || ''),
      customer_name: String(named.customer_name || row.customer_name || ''),
    };
  }

  const { data: order, error } = await supabase
    .from('orders')
    .select('id, order_code, status, admin_notes, license_key, download_count, amount, customer_notes, template_id, user_id')
    .eq('id', orderId)
    .maybeSingle();
  throwIfSupabaseError(error, 'get order for admin');
  if (!order) return null;

  const [tpl, customer] = await Promise.all([
    getRawTemplateById(Number(order.template_id)),
    getUserById(Number(order.user_id)),
  ]);
  if (!tpl) return null;
  const named = applyOrderCustomerName(order as Record<string, unknown>, customer?.name || '');
  return {
    id: Number(order.id),
    order_code: String(order.order_code),
    status: String(order.status) as OrderStatus,
    admin_notes: String(order.admin_notes || ''),
    license_key: order.license_key ? String(order.license_key) : null,
    download_count: Number(order.download_count || 0),
    amount: Number(order.amount || 0),
    slug: String(tpl.slug),
    template_name_en: String(tpl.name_en || tpl.slug),
    template_name_bn: String(tpl.name_bn || tpl.name_en || tpl.slug),
    customer_name: String(named.customer_name || customer?.name || ''),
  };
}

export async function updateOrderAdmin(
  orderId: number,
  input: {
    status: OrderStatus;
    licenseKey: string | null;
    adminNotes?: string;
    resetDownloads: boolean;
  }
): Promise<Record<string, unknown> | null> {
  if (!supabase) {
    if (input.resetDownloads) {
      db.prepare(
        `UPDATE orders
         SET status = ?, license_key = ?, admin_notes = COALESCE(?, admin_notes),
             download_count = 0, updated_at = datetime('now')
         WHERE id = ?`
      ).run(input.status, input.licenseKey, input.adminNotes ?? null, orderId);
    } else {
      db.prepare(
        `UPDATE orders
         SET status = ?, license_key = ?, admin_notes = COALESCE(?, admin_notes),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(input.status, input.licenseKey, input.adminNotes ?? null, orderId);
    }
    const updatedRow = db
      .prepare(
        `SELECT o.*, u.name as customer_name, u.email as customer_email,
                t.slug as template_slug, t.name_en as template_name_en,
                t.name_bn as template_name_bn
         FROM orders o
         JOIN users u ON u.id = o.user_id
         JOIN templates t ON t.id = o.template_id
         WHERE o.id = ?`
      )
      .get(orderId) as Record<string, unknown> | undefined;
    return updatedRow ? applyOrderCustomerName(updatedRow) : null;
  }

  const patch: Record<string, unknown> = {
    status: input.status,
    license_key: input.licenseKey,
    updated_at: new Date().toISOString(),
  };
  if (input.adminNotes !== undefined) {
    patch.admin_notes = input.adminNotes;
  }
  if (input.resetDownloads) {
    patch.download_count = 0;
  }

  const { data: order, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select('*')
    .maybeSingle();
  throwIfSupabaseError(error, 'update order status');
  if (!order) return null;

  const [customer, tpl] = await Promise.all([
    getUserById(Number(order.user_id)),
    getRawTemplateById(Number(order.template_id)),
  ]);
  return applyOrderCustomerName(
    {
      ...order,
      customer_name: customer?.name || '',
      customer_email: customer?.email || '',
      template_slug: tpl ? String(tpl.slug) : '',
      template_name_en: tpl ? String(tpl.name_en) : '',
      template_name_bn: tpl ? String(tpl.name_bn) : '',
    },
    customer?.name || ''
  );
}

export async function deleteOrderById(orderId: number): Promise<boolean> {
  if (!supabase) {
    const info = db.prepare('DELETE FROM orders WHERE id = ?').run(orderId);
    return Number(info.changes) > 0;
  }

  const { data, error } = await supabase
    .from('orders')
    .delete()
    .eq('id', orderId)
    .select('id');
  throwIfSupabaseError(error, 'delete order');
  return Boolean(data && data.length > 0);
}

// --- Tickets ---
export async function listTicketsByUser(userId: number): Promise<Array<Record<string, unknown>>> {
  if (!supabase) {
    const tickets = db
      .prepare(
        `SELECT tk.*, o.order_code
         FROM tickets tk
         LEFT JOIN orders o ON o.id = tk.order_id
         WHERE tk.user_id = ?
         ORDER BY tk.updated_at DESC`
      )
      .all(userId) as Array<Record<string, unknown>>;
    const getMessages = db.prepare(
      'SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC'
    );
    return tickets.map((tk) => ({ ...tk, messages: getMessages.all(Number(tk.id)) }));
  }

  const { data: tickets, error } = await supabase
    .from('tickets')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });
  throwIfSupabaseError(error, 'list user tickets');
  if (!tickets || tickets.length === 0) return [];

  const ticketIds = tickets.map((tk) => Number(tk.id));
  const orderIds = Array.from(
    new Set(tickets.map((tk) => tk.order_id).filter((id): id is number => typeof id === 'number'))
  );

  const [msgRes, ordRes] = await Promise.all([
    supabase
      .from('ticket_messages')
      .select('*')
      .in('ticket_id', ticketIds)
      .order('id', { ascending: true }),
    orderIds.length > 0
      ? supabase.from('orders').select('id, order_code').in('id', orderIds)
      : Promise.resolve({ data: [] as Array<{ id: number; order_code: string }>, error: null }),
  ]);
  throwIfSupabaseError(msgRes.error, 'load ticket messages');
  throwIfSupabaseError(ordRes.error, 'load order codes for tickets');

  const messagesByTicket = new Map<number, Array<Record<string, unknown>>>();
  for (const m of msgRes.data || []) {
    const tid = Number(m.ticket_id);
    const list = messagesByTicket.get(tid) || [];
    list.push(m as Record<string, unknown>);
    messagesByTicket.set(tid, list);
  }
  const orderCodeMap = new Map<number, string>();
  for (const o of ordRes.data || []) {
    orderCodeMap.set(Number(o.id), String(o.order_code));
  }

  return tickets.map((tk) => ({
    ...tk,
    order_code: tk.order_id ? orderCodeMap.get(Number(tk.order_id)) || null : null,
    messages: messagesByTicket.get(Number(tk.id)) || [],
  }));
}

export async function createTicket(input: {
  userId: number;
  senderName: string;
  orderIdRaw: number | null;
  subject: string;
  message: string;
}): Promise<Record<string, unknown>> {
  let validOrderId: number | null = null;

  if (!supabase) {
    if (input.orderIdRaw && Number.isInteger(input.orderIdRaw)) {
      const ownOrder = db
        .prepare('SELECT id FROM orders WHERE id = ? AND user_id = ?')
        .get(input.orderIdRaw, input.userId) as { id: number } | undefined;
      if (ownOrder) validOrderId = ownOrder.id;
    }

    const createTx = db.transaction(() => {
      const info = db
        .prepare('INSERT INTO tickets (user_id, order_id, subject, status) VALUES (?, ?, ?, ?)')
        .run(input.userId, validOrderId, input.subject, 'open');
      const ticketId = Number(info.lastInsertRowid);
      db.prepare(
        'INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, body) VALUES (?, ?, ?, ?)'
      ).run(ticketId, 'customer', input.senderName, input.message);
      return ticketId;
    });

    const ticketId = createTx();
    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as Record<
      string,
      unknown
    >;
    const messages = db
      .prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC')
      .all(ticketId);
    return { ...ticket, messages };
  }

  if (input.orderIdRaw && Number.isInteger(input.orderIdRaw)) {
    const { data: ownOrder, error } = await supabase
      .from('orders')
      .select('id')
      .eq('id', input.orderIdRaw)
      .eq('user_id', input.userId)
      .maybeSingle();
    throwIfSupabaseError(error, 'verify order ownership for ticket');
    if (ownOrder) validOrderId = Number(ownOrder.id);
  }

  const { data: ticket, error: tkErr } = await supabase
    .from('tickets')
    .insert({ user_id: input.userId, order_id: validOrderId, subject: input.subject, status: 'open' })
    .select('*')
    .single();
  throwIfSupabaseError(tkErr, 'create ticket');

  const { data: msg, error: msgErr } = await supabase
    .from('ticket_messages')
    .insert({
      ticket_id: Number(ticket.id),
      sender_role: 'customer',
      sender_name: input.senderName,
      body: input.message,
    })
    .select('*')
    .single();
  throwIfSupabaseError(msgErr, 'create ticket message');

  return { ...ticket, messages: msg ? [msg] : [] };
}

export async function getTicketOwner(ticketId: number): Promise<{ id: number; user_id: number } | null> {
  if (!supabase) {
    const row = db
      .prepare('SELECT id, user_id FROM tickets WHERE id = ?')
      .get(ticketId) as { id: number; user_id: number } | undefined;
    return row || null;
  }
  const { data, error } = await supabase
    .from('tickets')
    .select('id, user_id')
    .eq('id', ticketId)
    .maybeSingle();
  throwIfSupabaseError(error, 'get ticket');
  return data ? { id: Number(data.id), user_id: Number(data.user_id) } : null;
}

export async function replyToTicket(input: {
  ticketId: number;
  senderRole: UserRole;
  senderName: string;
  body: string;
}): Promise<Record<string, unknown>> {
  const nextStatus: TicketStatus = input.senderRole === 'admin' ? 'answered' : 'open';

  if (!supabase) {
    db.prepare(
      'INSERT INTO ticket_messages (ticket_id, sender_role, sender_name, body) VALUES (?, ?, ?, ?)'
    ).run(input.ticketId, input.senderRole, input.senderName, input.body);
    db.prepare("UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      nextStatus,
      input.ticketId
    );
    const updated = db.prepare('SELECT * FROM tickets WHERE id = ?').get(input.ticketId) as Record<
      string,
      unknown
    >;
    const messages = db
      .prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC')
      .all(input.ticketId);
    return { ...updated, messages };
  }

  const { error: msgErr } = await supabase.from('ticket_messages').insert({
    ticket_id: input.ticketId,
    sender_role: input.senderRole,
    sender_name: input.senderName,
    body: input.body,
  });
  throwIfSupabaseError(msgErr, 'insert ticket reply');

  const { data: updated, error: updErr } = await supabase
    .from('tickets')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', input.ticketId)
    .select('*')
    .single();
  throwIfSupabaseError(updErr, 'update ticket timestamp');

  const { data: messages, error: listErr } = await supabase
    .from('ticket_messages')
    .select('*')
    .eq('ticket_id', input.ticketId)
    .order('id', { ascending: true });
  throwIfSupabaseError(listErr, 'load ticket messages after reply');

  return { ...updated, messages: messages || [] };
}

export async function updateTicketStatus(ticketId: number, status: TicketStatus): Promise<void> {
  if (!supabase) {
    db.prepare("UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      status,
      ticketId
    );
    return;
  }
  const { error } = await supabase
    .from('tickets')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', ticketId);
  throwIfSupabaseError(error, 'update ticket status');
}

// --- Admin Overview ---
export async function getAdminOverview(): Promise<{
  orders: Array<Record<string, unknown>>;
  templates: FormattedAdminTemplate[];
  deletedNotices: Array<Record<string, unknown>>;
  tickets: Array<Record<string, unknown>>;
}> {
  if (!supabase) {
    const orders = (
      db
        .prepare(
          `SELECT o.*, u.name as customer_name, u.email as customer_email,
                  t.slug as template_slug, t.name_en as template_name_en,
                  t.name_bn as template_name_bn
           FROM orders o
           JOIN users u ON u.id = o.user_id
           JOIN templates t ON t.id = o.template_id
           ORDER BY o.id DESC`
        )
        .all() as Array<Record<string, unknown>>
    ).map((row) => applyOrderCustomerName(row));

    const templates = (
      db
        .prepare(
          `SELECT t.*,
                  (SELECT COUNT(*) FROM orders o WHERE o.template_id = t.id) as order_count
           FROM templates t
           WHERE t.is_deleted = 0
           ORDER BY t.id ASC`
        )
        .all() as Array<Record<string, unknown>>
    ).map((r) => formatAdminTemplate(r));

    const deletedNotices = db
      .prepare('SELECT * FROM deleted_template_notices ORDER BY id DESC')
      .all() as Array<Record<string, unknown>>;

    const tickets = db
      .prepare(
        `SELECT tk.*, u.name as customer_name, u.email as customer_email, o.order_code
         FROM tickets tk
         JOIN users u ON u.id = tk.user_id
         LEFT JOIN orders o ON o.id = tk.order_id
         ORDER BY tk.updated_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const getMessages = db.prepare(
      'SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY id ASC'
    );
    const enrichedTickets = tickets.map((tk) => ({
      ...tk,
      messages: getMessages.all(Number(tk.id)),
    }));

    return { orders, templates, deletedNotices, tickets: enrichedTickets };
  }

  const [ordersRes, templatesRes, noticesRes, ticketsRes, messagesRes, usersRes] = await Promise.all([
    supabase.from('orders').select('*').order('id', { ascending: false }),
    supabase.from('templates').select('*').order('id', { ascending: true }),
    supabase.from('deleted_template_notices').select('*').order('id', { ascending: false }),
    supabase.from('tickets').select('*').order('updated_at', { ascending: false }),
    supabase.from('ticket_messages').select('*').order('id', { ascending: true }),
    supabase.from('users').select('id, name, email, role'),
  ]);

  throwIfSupabaseError(ordersRes.error, 'load admin orders');
  throwIfSupabaseError(templatesRes.error, 'load admin templates');
  throwIfSupabaseError(noticesRes.error, 'load deleted template notices');
  throwIfSupabaseError(ticketsRes.error, 'load admin tickets');
  throwIfSupabaseError(messagesRes.error, 'load admin ticket messages');
  throwIfSupabaseError(usersRes.error, 'load admin users');

  const userMap = new Map<number, { name: string; email: string }>();
  for (const u of usersRes.data || []) {
    userMap.set(Number(u.id), { name: String(u.name), email: String(u.email) });
  }

  const allTemplatesMap = new Map<number, Record<string, unknown>>();
  for (const t of templatesRes.data || []) {
    allTemplatesMap.set(Number(t.id), t as Record<string, unknown>);
  }

  const orderCountByTemplate = new Map<number, number>();
  const orderCodeMap = new Map<number, string>();
  const orders: Array<Record<string, unknown>> = [];

  for (const o of ordersRes.data || []) {
    const tid = Number(o.template_id);
    orderCountByTemplate.set(tid, (orderCountByTemplate.get(tid) || 0) + 1);
    orderCodeMap.set(Number(o.id), String(o.order_code));
    const u = userMap.get(Number(o.user_id));
    const t = allTemplatesMap.get(tid);
    if (!u || !t) continue;
    orders.push(
      applyOrderCustomerName(
        {
          ...o,
          customer_name: u.name,
          customer_email: u.email,
          template_slug: String(t.slug),
          template_name_en: String(t.name_en),
          template_name_bn: String(t.name_bn),
        },
        u.name
      )
    );
  }

  const galleries = hasTemplateImagesColumn ? {} : await loadTemplateGalleriesMap();
  const templates = (templatesRes.data || [])
    .filter((t) => Number(t.is_deleted || 0) === 0)
    .map((t) =>
      formatAdminTemplate(
        t as Record<string, unknown>,
        orderCountByTemplate.get(Number(t.id)) || 0,
        galleries[String(t.id)]
      )
    );

  const messagesByTicket = new Map<number, Array<Record<string, unknown>>>();
  for (const m of messagesRes.data || []) {
    const tkId = Number(m.ticket_id);
    const list = messagesByTicket.get(tkId) || [];
    list.push(m as Record<string, unknown>);
    messagesByTicket.set(tkId, list);
  }

  const tickets: Array<Record<string, unknown>> = [];
  for (const tk of ticketsRes.data || []) {
    const u = userMap.get(Number(tk.user_id));
    if (!u) continue;
    tickets.push({
      ...tk,
      customer_name: u.name,
      customer_email: u.email,
      order_code: tk.order_id ? orderCodeMap.get(Number(tk.order_id)) || null : null,
      messages: messagesByTicket.get(Number(tk.id)) || [],
    });
  }

  return {
    orders,
    templates,
    deletedNotices: (noticesRes.data || []) as Array<Record<string, unknown>>,
    tickets,
  };
}

// --- Sub-Admins (RBAC, Firebase Auth-backed, dual SQLite / Supabase table / private storage) ---
function formatSubAdminRow(row: Record<string, unknown>): SubAdminRecord {
  const activeRaw = row.is_active;
  const isActive =
    typeof activeRaw === 'boolean' ? activeRaw : Number(activeRaw ?? 1) === 1;
  return {
    id: String(row.id),
    name: String(row.name),
    user_id: String(row.user_id).trim().toLowerCase(),
    firebase_uid: String(row.firebase_uid),
    firebase_email: String(row.firebase_email).trim().toLowerCase(),
    role: 'sub_admin',
    is_active: isActive,
    auth_version: Math.max(1, Number(row.auth_version ?? 1)),
    created_by_id:
      row.created_by_id === null || row.created_by_id === undefined
        ? null
        : Number(row.created_by_id),
    created_by_name: String(row.created_by_name || 'Main Admin'),
    last_login_at: row.last_login_at ? String(row.last_login_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at || row.created_at),
  };
}

export function toPublicSubAdmin(sa: SubAdminRecord): SubAdminPublic {
  return {
    id: sa.id,
    name: sa.name,
    user_id: sa.user_id,
    role: 'sub_admin',
    is_active: sa.is_active,
    auth_linked: Boolean(sa.firebase_uid),
    created_by_name: sa.created_by_name,
    last_login_at: sa.last_login_at,
    created_at: sa.created_at,
    updated_at: sa.updated_at,
  };
}

async function loadSubAdminsFromBucket(force = false): Promise<SubAdminRecord[]> {
  if (!supabase) return [];
  if (!force && subAdminsCache) return subAdminsCache;
  const { data, error } = await supabase.storage.from(META_BUCKET).download(SUB_ADMINS_OBJECT_PATH);
  if (error || !data) {
    subAdminsCache = [];
    return subAdminsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      subAdminsCache = [];
      return subAdminsCache;
    }
    subAdminsCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatSubAdminRow);
    return subAdminsCache;
  } catch {
    subAdminsCache = [];
    return subAdminsCache;
  }
}

async function saveSubAdminsToBucket(records: SubAdminRecord[]): Promise<void> {
  if (!supabase) return;
  const payload = Buffer.from(JSON.stringify(records), 'utf8');
  const { error } = await supabase.storage.from(META_BUCKET).upload(SUB_ADMINS_OBJECT_PATH, payload, {
    contentType: 'application/json',
    upsert: true,
  });
  throwIfSupabaseError(error, 'save sub-admins');
  subAdminsCache = records;
}

function runSerializedSubAdmin<T>(fn: () => Promise<T>): Promise<T> {
  const next = subAdminWriteQueue.then(fn, fn);
  subAdminWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function listSubAdmins(): Promise<SubAdminPublic[]> {
  if (!supabase) {
    const rows = db
      .prepare('SELECT * FROM sub_admins ORDER BY created_at DESC, id DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => toPublicSubAdmin(formatSubAdminRow(r)));
  }
  if (hasSubAdminsTable) {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error) {
      return (data || []).map((r) => toPublicSubAdmin(formatSubAdminRow(r as Record<string, unknown>)));
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'list sub-admins');
    }
  }
  const all = await loadSubAdminsFromBucket(true);
  return [...all]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(toPublicSubAdmin);
}

export async function getSubAdminById(id: string): Promise<SubAdminRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db.prepare('SELECT * FROM sub_admins WHERE id = ?').get(trimmed) as
      | Record<string, unknown>
      | undefined;
    return row ? formatSubAdminRow(row) : null;
  }
  if (hasSubAdminsTable) {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatSubAdminRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'get sub-admin by id');
    }
  }
  const all = await loadSubAdminsFromBucket();
  return all.find((sa) => sa.id === trimmed) || null;
}

export async function getSubAdminByUserId(userId: string): Promise<SubAdminRecord | null> {
  const normalized = userId.trim().toLowerCase();
  if (!normalized) return null;

  if (!supabase) {
    const row = db.prepare('SELECT * FROM sub_admins WHERE user_id = ?').get(normalized) as
      | Record<string, unknown>
      | undefined;
    return row ? formatSubAdminRow(row) : null;
  }
  if (hasSubAdminsTable) {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('*')
      .eq('user_id', normalized)
      .maybeSingle();
    if (!error) {
      return data ? formatSubAdminRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'get sub-admin by user_id');
    }
  }
  const all = await loadSubAdminsFromBucket(true);
  return all.find((sa) => sa.user_id === normalized) || null;
}

export async function getSubAdminByFirebaseUid(uid: string): Promise<SubAdminRecord | null> {
  const trimmed = uid.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db.prepare('SELECT * FROM sub_admins WHERE firebase_uid = ?').get(trimmed) as
      | Record<string, unknown>
      | undefined;
    return row ? formatSubAdminRow(row) : null;
  }
  if (hasSubAdminsTable) {
    const { data, error } = await supabase
      .from('sub_admins')
      .select('*')
      .eq('firebase_uid', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatSubAdminRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'get sub-admin by firebase_uid');
    }
  }
  const all = await loadSubAdminsFromBucket(true);
  return all.find((sa) => sa.firebase_uid === trimmed) || null;
}

export async function createSubAdmin(input: {
  name: string;
  userId: string;
  firebaseUid: string;
  firebaseEmail: string;
  createdById: number;
  createdByName: string;
}): Promise<SubAdminRecord> {
  const normalizedUserId = input.userId.trim().toLowerCase();
  const normalizedFbEmail = input.firebaseEmail.trim().toLowerCase();
  const id = `sa_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const nowIso = new Date().toISOString();

  if (!supabase) {
    try {
      db.prepare(
        `INSERT INTO sub_admins (
          id, name, user_id, firebase_uid, firebase_email, role, is_active, auth_version,
          created_by_id, created_by_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'sub_admin', 1, 1, ?, ?, ?, ?)`
      ).run(
        id,
        input.name,
        normalizedUserId,
        input.firebaseUid,
        normalizedFbEmail,
        input.createdById,
        input.createdByName,
        nowIso,
        nowIso
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        throw new StoreError('This User ID is already taken.', 'DUPLICATE');
      }
      throw err;
    }
    const created = await getSubAdminById(id);
    if (!created) throw new StoreError('Could not load created sub-admin.', 'DB_ERROR');
    return created;
  }

  if (hasSubAdminsTable) {
    const { data, error } = await supabase
      .from('sub_admins')
      .insert({
        id,
        name: input.name,
        user_id: normalizedUserId,
        firebase_uid: input.firebaseUid,
        firebase_email: normalizedFbEmail,
        role: 'sub_admin',
        is_active: true,
        auth_version: 1,
        created_by_id: input.createdById,
        created_by_name: input.createdByName,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (!error && data) {
      return formatSubAdminRow(data as Record<string, unknown>);
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'create sub-admin');
    }
  }

  return runSerializedSubAdmin(async () => {
    const all = await loadSubAdminsFromBucket(true);
    if (
      all.some(
        (sa) =>
          sa.user_id === normalizedUserId ||
          sa.firebase_uid === input.firebaseUid ||
          sa.firebase_email === normalizedFbEmail
      )
    ) {
      throw new StoreError('This User ID is already taken.', 'DUPLICATE');
    }
    const record: SubAdminRecord = {
      id,
      name: input.name,
      user_id: normalizedUserId,
      firebase_uid: input.firebaseUid,
      firebase_email: normalizedFbEmail,
      role: 'sub_admin',
      is_active: true,
      auth_version: 1,
      created_by_id: input.createdById,
      created_by_name: input.createdByName,
      last_login_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    await saveSubAdminsToBucket([record, ...all]);
    return record;
  });
}

export async function updateSubAdmin(
  id: string,
  patch: {
    name?: string;
    userId?: string;
    isActive?: boolean;
    firebaseUid?: string;
    firebaseEmail?: string;
    bumpAuthVersion?: boolean;
    lastLoginAt?: string;
  }
): Promise<SubAdminRecord | null> {
  const nowIso = new Date().toISOString();
  const normalizedUserId = patch.userId !== undefined ? patch.userId.trim().toLowerCase() : undefined;
  const normalizedFbEmail =
    patch.firebaseEmail !== undefined ? patch.firebaseEmail.trim().toLowerCase() : undefined;

  if (!supabase) {
    const existing = await getSubAdminById(id);
    if (!existing) return null;
    const nextAuthVersion = patch.bumpAuthVersion ? existing.auth_version + 1 : existing.auth_version;
    try {
      db.prepare(
        `UPDATE sub_admins
         SET name = ?, user_id = ?, is_active = ?, firebase_uid = ?, firebase_email = ?,
             auth_version = ?, last_login_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        patch.name ?? existing.name,
        normalizedUserId ?? existing.user_id,
        (patch.isActive ?? existing.is_active) ? 1 : 0,
        patch.firebaseUid ?? existing.firebase_uid,
        normalizedFbEmail ?? existing.firebase_email,
        nextAuthVersion,
        patch.lastLoginAt ?? existing.last_login_at,
        patch.lastLoginAt && Object.keys(patch).length === 1 ? existing.updated_at : nowIso,
        id
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        throw new StoreError('This User ID is already taken.', 'DUPLICATE');
      }
      throw err;
    }
    return getSubAdminById(id);
  }

  if (hasSubAdminsTable) {
    const existing = await getSubAdminById(id);
    if (!existing) return null;
    const nextAuthVersion = patch.bumpAuthVersion ? existing.auth_version + 1 : existing.auth_version;
    const dbPatch: Record<string, unknown> = {
      name: patch.name ?? existing.name,
      user_id: normalizedUserId ?? existing.user_id,
      is_active: patch.isActive ?? existing.is_active,
      firebase_uid: patch.firebaseUid ?? existing.firebase_uid,
      firebase_email: normalizedFbEmail ?? existing.firebase_email,
      auth_version: nextAuthVersion,
      last_login_at: patch.lastLoginAt ?? existing.last_login_at,
    };
    if (!(patch.lastLoginAt && Object.keys(patch).length === 1)) {
      dbPatch.updated_at = nowIso;
    }
    const { data, error } = await supabase
      .from('sub_admins')
      .update(dbPatch)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (!error) {
      return data ? formatSubAdminRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'update sub-admin');
    }
  }

  return runSerializedSubAdmin(async () => {
    const all = await loadSubAdminsFromBucket(true);
    const idx = all.findIndex((sa) => sa.id === id);
    if (idx === -1) return null;
    const existing = all[idx];
    if (
      normalizedUserId !== undefined &&
      all.some((sa) => sa.id !== id && sa.user_id === normalizedUserId)
    ) {
      throw new StoreError('This User ID is already taken.', 'DUPLICATE');
    }
    const updated: SubAdminRecord = {
      ...existing,
      name: patch.name ?? existing.name,
      user_id: normalizedUserId ?? existing.user_id,
      is_active: patch.isActive ?? existing.is_active,
      firebase_uid: patch.firebaseUid ?? existing.firebase_uid,
      firebase_email: normalizedFbEmail ?? existing.firebase_email,
      auth_version: patch.bumpAuthVersion ? existing.auth_version + 1 : existing.auth_version,
      last_login_at: patch.lastLoginAt ?? existing.last_login_at,
      updated_at:
        patch.lastLoginAt && Object.keys(patch).length === 1 ? existing.updated_at : nowIso,
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveSubAdminsToBucket(nextList);
    return updated;
  });
}

export async function deleteSubAdmin(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM sub_admins WHERE id = ?').run(trimmed);
    return Number(info.changes) > 0;
  }

  if (hasSubAdminsTable) {
    const { data, error } = await supabase
      .from('sub_admins')
      .delete()
      .eq('id', trimmed)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasSubAdminsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete sub-admin');
    }
  }

  return runSerializedSubAdmin(async () => {
    const all = await loadSubAdminsFromBucket(true);
    const nextList = all.filter((sa) => sa.id !== trimmed);
    if (nextList.length === all.length) return false;
    await saveSubAdminsToBucket(nextList);
    return true;
  });
}

// --- Admin Activity Logs (Main Admin can view and permanently delete to free storage) ---
function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

function formatActivityLogRow(row: Record<string, unknown>): ActivityLogRecord {
  return {
    id: String(row.id),
    actor_role: row.actor_role === 'admin' ? 'admin' : 'sub_admin',
    actor_id: String(row.actor_id),
    actor_name: String(row.actor_name),
    actor_user_id: String(row.actor_user_id),
    action: String(row.action) as ActivityAction,
    entity_type: String(row.entity_type) as ActivityEntityType,
    entity_id: String(row.entity_id || ''),
    entity_label: String(row.entity_label || ''),
    summary: String(row.summary || ''),
    previous_data: parseJsonObject(row.previous_data),
    updated_data: parseJsonObject(row.updated_data),
    created_at: String(row.created_at),
  };
}

async function loadActivityLogsFromBucket(force = false): Promise<ActivityLogRecord[]> {
  if (!supabase) return [];
  if (!force && activityLogsCache) return activityLogsCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(ACTIVITY_LOGS_OBJECT_PATH);
  if (error || !data) {
    activityLogsCache = [];
    return activityLogsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      activityLogsCache = [];
      return activityLogsCache;
    }
    activityLogsCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatActivityLogRow);
    return activityLogsCache;
  } catch {
    activityLogsCache = [];
    return activityLogsCache;
  }
}

export async function appendActivityLog(input: {
  actorRole: 'admin' | 'sub_admin';
  actorId: string;
  actorName: string;
  actorUserId: string;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityId?: string | number;
  entityLabel?: string;
  summary?: string;
  previousData?: Record<string, unknown> | null;
  updatedData?: Record<string, unknown> | null;
}): Promise<ActivityLogRecord> {
  const record: ActivityLogRecord = {
    id: `log_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`,
    actor_role: input.actorRole,
    actor_id: input.actorId,
    actor_name: input.actorName.slice(0, 100),
    actor_user_id: input.actorUserId.slice(0, 100),
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId !== undefined ? String(input.entityId) : '',
    entity_label: (input.entityLabel || '').slice(0, 200),
    summary: (input.summary || '').slice(0, 300),
    previous_data: input.previousData ?? null,
    updated_data: input.updatedData ?? null,
    created_at: new Date().toISOString(),
  };

  if (!supabase) {
    db.prepare(
      `INSERT INTO admin_activity_logs (
        id, actor_role, actor_id, actor_name, actor_user_id, action, entity_type,
        entity_id, entity_label, summary, previous_data, updated_data, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.id,
      record.actor_role,
      record.actor_id,
      record.actor_name,
      record.actor_user_id,
      record.action,
      record.entity_type,
      record.entity_id,
      record.entity_label,
      record.summary,
      record.previous_data ? JSON.stringify(record.previous_data) : null,
      record.updated_data ? JSON.stringify(record.updated_data) : null,
      record.created_at
    );
    return record;
  }

  if (hasActivityLogsTable) {
    const { error } = await supabase.from('admin_activity_logs').insert({
      id: record.id,
      actor_role: record.actor_role,
      actor_id: record.actor_id,
      actor_name: record.actor_name,
      actor_user_id: record.actor_user_id,
      action: record.action,
      entity_type: record.entity_type,
      entity_id: record.entity_id,
      entity_label: record.entity_label,
      summary: record.summary,
      previous_data: record.previous_data,
      updated_data: record.updated_data,
      created_at: record.created_at,
    });
    if (!error) return record;
    if (isMissingTableError(error)) {
      hasActivityLogsTable = false;
    } else {
      throwIfSupabaseError(error, 'append activity log');
    }
  }

  const client = supabase;
  const run = activityLogWriteQueue.then(async () => {
    const existing = await loadActivityLogsFromBucket(false);
    let next = [record, ...existing];
    let serialized = Buffer.from(JSON.stringify(next), 'utf8');

    // Rotate older entries into an immutable archive blob if the active log exceeds safe size
    if (serialized.length > ACTIVITY_LOGS_MAX_BYTES && next.length > 40) {
      const splitIndex = Math.max(20, Math.floor(next.length * 0.6));
      const archived = next.slice(splitIndex);
      next = next.slice(0, splitIndex);
      const archiveBuf = Buffer.from(JSON.stringify(archived), 'utf8');
      await client.storage
        .from(META_BUCKET)
        .upload(`activity_logs_archive_${Date.now()}.json`, archiveBuf, {
          contentType: 'application/json',
          upsert: false,
        })
        .catch(() => {});
      serialized = Buffer.from(JSON.stringify(next), 'utf8');
    }

    const { error } = await client.storage
      .from(META_BUCKET)
      .upload(ACTIVITY_LOGS_OBJECT_PATH, serialized, {
        contentType: 'application/json',
        upsert: true,
      });
    throwIfSupabaseError(error, 'save activity log');
    activityLogsCache = next;
    return record;
  });
  activityLogWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listActivityLogs(filters?: {
  subAdminId?: string;
  actorRole?: 'all' | 'sub_admin' | 'admin';
  action?: string;
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{ logs: ActivityLogRecord[]; total: number }> {
  const limit = Math.min(200, Math.max(1, Number(filters?.limit || 100)));
  const offset = Math.max(0, Number(filters?.offset || 0));
  const subAdminId = (filters?.subAdminId || '').trim();
  const actorRole = filters?.actorRole || 'all';
  const action = (filters?.action || '').trim();
  const term = (filters?.q || '').trim().toLowerCase();

  let all: ActivityLogRecord[];

  if (!supabase) {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (subAdminId) {
      clauses.push('actor_id = ?');
      params.push(subAdminId);
    } else if (actorRole === 'sub_admin' || actorRole === 'admin') {
      clauses.push('actor_role = ?');
      params.push(actorRole);
    }
    if (action && action !== 'all') {
      clauses.push('action = ?');
      params.push(action);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM admin_activity_logs ${where} ORDER BY created_at DESC LIMIT 500`)
      .all(...params) as Array<Record<string, unknown>>;
    all = rows.map(formatActivityLogRow);
  } else if (hasActivityLogsTable) {
    let query = supabase
      .from('admin_activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);
    if (subAdminId) {
      query = query.eq('actor_id', subAdminId);
    } else if (actorRole === 'sub_admin' || actorRole === 'admin') {
      query = query.eq('actor_role', actorRole);
    }
    if (action && action !== 'all') {
      query = query.eq('action', action);
    }
    const { data, error } = await query;
    if (!error) {
      all = (data || []).map((r) => formatActivityLogRow(r as Record<string, unknown>));
    } else if (isMissingTableError(error)) {
      hasActivityLogsTable = false;
      all = await loadActivityLogsFromBucket(true);
    } else {
      throwIfSupabaseError(error, 'list activity logs');
      all = [];
    }
  } else {
    all = [...(await loadActivityLogsFromBucket(true))];
  }

  let filtered = all;
  if (subAdminId) {
    filtered = filtered.filter((log) => log.actor_id === subAdminId);
  } else if (actorRole === 'sub_admin' || actorRole === 'admin') {
    filtered = filtered.filter((log) => log.actor_role === actorRole);
  }
  if (action && action !== 'all') {
    filtered = filtered.filter((log) => log.action === action);
  }
  if (term) {
    filtered = filtered.filter(
      (log) =>
        log.actor_name.toLowerCase().includes(term) ||
        log.actor_user_id.toLowerCase().includes(term) ||
        log.entity_label.toLowerCase().includes(term) ||
        log.summary.toLowerCase().includes(term) ||
        log.action.toLowerCase().includes(term)
    );
  }

  filtered.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return {
    logs: filtered.slice(offset, offset + limit),
    total: filtered.length,
  };
}

export async function deleteActivityLogById(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM admin_activity_logs WHERE id = ?').run(trimmed);
    return Number(info.changes) > 0;
  }

  if (hasActivityLogsTable) {
    const { data, error } = await supabase
      .from('admin_activity_logs')
      .delete()
      .eq('id', trimmed)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasActivityLogsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete activity log');
    }
  }

  const client = supabase;
  const run = activityLogWriteQueue.then(async () => {
    const existing = await loadActivityLogsFromBucket(true);
    const next = existing.filter((log) => log.id !== trimmed);
    if (next.length === existing.length) return false;
    const serialized = Buffer.from(JSON.stringify(next), 'utf8');
    const { error } = await client.storage
      .from(META_BUCKET)
      .upload(ACTIVITY_LOGS_OBJECT_PATH, serialized, {
        contentType: 'application/json',
        upsert: true,
      });
    throwIfSupabaseError(error, 'delete activity log from bucket');
    activityLogsCache = next;
    return true;
  });
  activityLogWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function deleteActivityLogs(options?: {
  subAdminId?: string;
  olderThanDays?: number;
}): Promise<{ deletedCount: number }> {
  const subAdminId = (options?.subAdminId || '').trim();
  const hasCutoff =
    options?.olderThanDays !== undefined &&
    Number.isFinite(options.olderThanDays) &&
    options.olderThanDays > 0;
  const days = hasCutoff ? Math.min(3650, Math.max(1, Math.floor(Number(options?.olderThanDays)))) : 0;
  const cutoffMs = hasCutoff ? Date.now() - days * 86_400_000 : 0;
  const cutoffIso = hasCutoff ? new Date(cutoffMs).toISOString() : '';

  if (!supabase) {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (subAdminId) {
      clauses.push('actor_id = ?');
      params.push(subAdminId);
    }
    if (cutoffIso) {
      clauses.push('created_at < ?');
      params.push(cutoffIso);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const info = db.prepare(`DELETE FROM admin_activity_logs ${where}`).run(...params);
    return { deletedCount: Number(info.changes) };
  }

  if (hasActivityLogsTable) {
    let query = supabase.from('admin_activity_logs').delete({ count: 'exact' });
    if (subAdminId) {
      query = query.eq('actor_id', subAdminId);
    }
    if (cutoffIso) {
      query = query.lt('created_at', cutoffIso);
    }
    if (!subAdminId && !cutoffIso) {
      query = query.neq('id', '');
    }
    const { count, error } = await query;
    if (!error) {
      return { deletedCount: Number(count || 0) };
    }
    if (isMissingTableError(error)) {
      hasActivityLogsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete activity logs');
    }
  }

  const client = supabase;
  const run = activityLogWriteQueue.then(async () => {
    const existing = await loadActivityLogsFromBucket(true);
    const shouldDelete = (log: ActivityLogRecord) => {
      if (subAdminId && log.actor_id !== subAdminId) return false;
      if (cutoffIso && !(log.created_at < cutoffIso)) return false;
      return true;
    };
    const next = existing.filter((log) => !shouldDelete(log));
    const deletedCount = existing.length - next.length;

    if (deletedCount > 0 || (!subAdminId && !cutoffIso)) {
      const serialized = Buffer.from(JSON.stringify(next), 'utf8');
      const { error } = await client.storage
        .from(META_BUCKET)
        .upload(ACTIVITY_LOGS_OBJECT_PATH, serialized, {
          contentType: 'application/json',
          upsert: true,
        });
      throwIfSupabaseError(error, 'delete activity logs from bucket');
      activityLogsCache = next;
    }

    // Best-effort cleanup of rotated archive blobs when clearing all (or older archives without sub-admin filter)
    if (!subAdminId) {
      try {
        const { data: files } = await client.storage
          .from(META_BUCKET)
          .list('', { limit: 1000, search: 'activity_logs_archive_' });
        const toRemove = (files || [])
          .filter((file) => {
            if (!file.name.startsWith('activity_logs_archive_') || !file.name.endsWith('.json')) {
              return false;
            }
            if (!cutoffIso) return true;
            const rawTs = file.name
              .replace('activity_logs_archive_', '')
              .replace('.json', '');
            const ts = Number(rawTs);
            return Number.isFinite(ts) && ts < cutoffMs;
          })
          .map((file) => file.name);
        if (toRemove.length > 0) {
          await client.storage.from(META_BUCKET).remove(toRemove);
        }
      } catch {
        // Ignore archive cleanup errors so primary deletion succeeds cleanly
      }
    }

    return { deletedCount };
  });
  activityLogWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

// --- Coupon Codes (Managed by both Main Admin & Sub-Admins) ---
function formatCouponRow(row: Record<string, unknown>): CouponRecord {
  return {
    id: String(row.id),
    code: String(row.code || '').trim().toUpperCase(),
    discount_percent: Math.max(1, Math.min(100, Math.round(Number(row.discount_percent || 1)))),
    is_active: row.is_active === true || Number(row.is_active) === 1,
    usage_count: Math.max(0, Math.round(Number(row.usage_count || 0))),
    created_by_role: row.created_by_role === 'sub_admin' ? 'sub_admin' : 'admin',
    created_by_id: String(row.created_by_id || ''),
    created_by_name: String(row.created_by_name || ''),
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

async function loadCouponsFromBucket(force = false): Promise<CouponRecord[]> {
  if (!supabase) return [];
  if (!force && couponsCache) return couponsCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(COUPONS_OBJECT_PATH);
  if (error || !data) {
    couponsCache = [];
    return couponsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      couponsCache = [];
      return couponsCache;
    }
    couponsCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatCouponRow);
    return couponsCache;
  } catch {
    couponsCache = [];
    return couponsCache;
  }
}

async function saveCouponsToBucket(list: CouponRecord[]): Promise<void> {
  if (!supabase) return;
  const serialized = Buffer.from(JSON.stringify(list), 'utf8');
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(COUPONS_OBJECT_PATH, serialized, {
      contentType: 'application/json',
      upsert: true,
    });
  throwIfSupabaseError(error, 'save coupons');
  couponsCache = list;
}

function enqueueCouponWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = couponWriteQueue.then(task);
  couponWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listCoupons(): Promise<CouponRecord[]> {
  if (!supabase) {
    const rows = db
      .prepare('SELECT * FROM coupons ORDER BY created_at DESC, rowid DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map(formatCouponRow);
  }

  if (hasCouponsTable) {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error) {
      return (data || []).map((r) => formatCouponRow(r as Record<string, unknown>));
    }
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      throwIfSupabaseError(error, 'list coupons');
    }
  }

  const items = await loadCouponsFromBucket(true);
  return [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getCouponById(id: string): Promise<CouponRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM coupons WHERE id = ?')
      .get(trimmed) as Record<string, unknown> | undefined;
    return row ? formatCouponRow(row) : null;
  }

  if (hasCouponsTable) {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatCouponRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      throwIfSupabaseError(error, 'get coupon by id');
    }
  }

  const all = await loadCouponsFromBucket(true);
  return all.find((c) => c.id === trimmed) || null;
}

export async function getCouponByCode(code: string): Promise<CouponRecord | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM coupons WHERE UPPER(code) = ?')
      .get(normalized) as Record<string, unknown> | undefined;
    return row ? formatCouponRow(row) : null;
  }

  if (hasCouponsTable) {
    const { data, error } = await supabase
      .from('coupons')
      .select('*')
      .eq('code', normalized)
      .maybeSingle();
    if (!error) {
      return data ? formatCouponRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      throwIfSupabaseError(error, 'get coupon by code');
    }
  }

  const all = await loadCouponsFromBucket(true);
  return all.find((c) => c.code.toUpperCase() === normalized) || null;
}

export async function createCoupon(input: {
  code: string;
  discountPercent: number;
  isActive?: boolean;
  createdByRole: 'admin' | 'sub_admin';
  createdById: string;
  createdByName: string;
}): Promise<CouponRecord> {
  const normalizedCode = input.code.trim().toUpperCase();
  const discountPercent = Math.max(1, Math.min(100, Math.round(input.discountPercent)));
  const isActive = input.isActive !== false;
  const nowIso = new Date().toISOString();
  const id = `cpn_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const record: CouponRecord = {
    id,
    code: normalizedCode,
    discount_percent: discountPercent,
    is_active: isActive,
    usage_count: 0,
    created_by_role: input.createdByRole,
    created_by_id: input.createdById,
    created_by_name: input.createdByName.slice(0, 100),
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (!supabase) {
    try {
      db.prepare(
        `INSERT INTO coupons (
          id, code, discount_percent, is_active, usage_count,
          created_by_role, created_by_id, created_by_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
      ).run(
        record.id,
        record.code,
        record.discount_percent,
        record.is_active ? 1 : 0,
        record.created_by_role,
        record.created_by_id,
        record.created_by_name,
        record.created_at,
        record.updated_at
      );
      return record;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('unique')) {
        throw new StoreError('This coupon code already exists.', 'DUPLICATE');
      }
      throw err;
    }
  }

  if (hasCouponsTable) {
    const { data, error } = await supabase
      .from('coupons')
      .insert({
        id: record.id,
        code: record.code,
        discount_percent: record.discount_percent,
        is_active: record.is_active ? 1 : 0,
        usage_count: 0,
        created_by_role: record.created_by_role,
        created_by_id: record.created_by_id,
        created_by_name: record.created_by_name,
        created_at: record.created_at,
        updated_at: record.updated_at,
      })
      .select('*')
      .single();
    if (!error && data) {
      return formatCouponRow(data as Record<string, unknown>);
    }
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      throwIfSupabaseError(error, 'create coupon');
    }
  }

  return enqueueCouponWrite(async () => {
    const all = await loadCouponsFromBucket(true);
    if (all.some((c) => c.code.toUpperCase() === normalizedCode)) {
      throw new StoreError('This coupon code already exists.', 'DUPLICATE');
    }
    const nextList = [record, ...all];
    await saveCouponsToBucket(nextList);
    return record;
  });
}

export async function updateCoupon(
  id: string,
  patch: {
    code?: string;
    discountPercent?: number;
    isActive?: boolean;
  }
): Promise<CouponRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getCouponById(trimmed);
    if (!existing) return null;
    const nextCode = patch.code !== undefined ? patch.code.trim().toUpperCase() : existing.code;
    const nextDiscount =
      patch.discountPercent !== undefined
        ? Math.max(1, Math.min(100, Math.round(patch.discountPercent)))
        : existing.discount_percent;
    const nextActive = patch.isActive !== undefined ? patch.isActive : existing.is_active;

    try {
      db.prepare(
        `UPDATE coupons
         SET code = ?, discount_percent = ?, is_active = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextCode, nextDiscount, nextActive ? 1 : 0, nowIso, trimmed);
      return getCouponById(trimmed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('unique')) {
        throw new StoreError('This coupon code already exists.', 'DUPLICATE');
      }
      throw err;
    }
  }

  if (hasCouponsTable) {
    const existing = await getCouponById(trimmed);
    if (!existing) return null;
    const payload: Record<string, unknown> = { updated_at: nowIso };
    if (patch.code !== undefined) payload.code = patch.code.trim().toUpperCase();
    if (patch.discountPercent !== undefined) {
      payload.discount_percent = Math.max(1, Math.min(100, Math.round(patch.discountPercent)));
    }
    if (patch.isActive !== undefined) payload.is_active = patch.isActive ? 1 : 0;

    const { data, error } = await supabase
      .from('coupons')
      .update(payload)
      .eq('id', trimmed)
      .select('*')
      .maybeSingle();
    if (!error) {
      return data ? formatCouponRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      throwIfSupabaseError(error, 'update coupon');
    }
  }

  return enqueueCouponWrite(async () => {
    const all = await loadCouponsFromBucket(true);
    const idx = all.findIndex((c) => c.id === trimmed);
    if (idx === -1) return null;
    const existing = all[idx];
    const nextCode = patch.code !== undefined ? patch.code.trim().toUpperCase() : existing.code;
    if (nextCode !== existing.code && all.some((c, i) => i !== idx && c.code.toUpperCase() === nextCode)) {
      throw new StoreError('This coupon code already exists.', 'DUPLICATE');
    }
    const updated: CouponRecord = {
      ...existing,
      code: nextCode,
      discount_percent:
        patch.discountPercent !== undefined
          ? Math.max(1, Math.min(100, Math.round(patch.discountPercent)))
          : existing.discount_percent,
      is_active: patch.isActive !== undefined ? patch.isActive : existing.is_active,
      updated_at: nowIso,
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveCouponsToBucket(nextList);
    return updated;
  });
}

export async function deleteCoupon(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM coupons WHERE id = ?').run(trimmed);
    return Number(info.changes) > 0;
  }

  if (hasCouponsTable) {
    const { data, error } = await supabase
      .from('coupons')
      .delete()
      .eq('id', trimmed)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete coupon');
    }
  }

  return enqueueCouponWrite(async () => {
    const all = await loadCouponsFromBucket(true);
    const nextList = all.filter((c) => c.id !== trimmed);
    if (nextList.length === all.length) return false;
    await saveCouponsToBucket(nextList);
    return true;
  });
}

export async function incrementCouponUsage(code: string): Promise<void> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return;

  if (!supabase) {
    db.prepare(
      'UPDATE coupons SET usage_count = usage_count + 1, updated_at = ? WHERE UPPER(code) = ?'
    ).run(new Date().toISOString(), normalized);
    return;
  }

  if (hasCouponsTable) {
    const existing = await getCouponByCode(normalized);
    if (!existing) return;
    const { error } = await supabase
      .from('coupons')
      .update({
        usage_count: existing.usage_count + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id);
    if (!error) return;
    if (isMissingTableError(error)) {
      hasCouponsTable = false;
    } else {
      console.warn('[WebKino Supabase] Could not increment coupon usage:', error.message);
      return;
    }
  }

  await enqueueCouponWrite(async () => {
    const all = await loadCouponsFromBucket(true);
    const idx = all.findIndex((c) => c.code.toUpperCase() === normalized);
    if (idx === -1) return;
    const nextList = [...all];
    nextList[idx] = {
      ...all[idx],
      usage_count: all[idx].usage_count + 1,
      updated_at: new Date().toISOString(),
    };
    await saveCouponsToBucket(nextList);
  });
}

// --- Service Ratings (Any logged-in customer can rate; no purchase required; Main Admin & Sub-Admin can delete) ---
function formatServiceRatingRow(row: Record<string, unknown>): ServiceRatingRecord {
  const numericRating = Math.round(Number(row.rating || 1));
  return {
    id: String(row.id),
    user_id: Number(row.user_id || 0),
    user_name: String(row.user_name || 'Customer').trim().slice(0, 100) || 'Customer',
    user_email: String(row.user_email || '').trim().slice(0, 180),
    rating: Math.max(1, Math.min(5, numericRating)),
    comment: String(row.comment || '').trim().slice(0, 500),
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

async function loadRatingsFromBucket(force = false): Promise<ServiceRatingRecord[]> {
  if (!supabase) return [];
  if (!force && ratingsCache) return ratingsCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(RATINGS_OBJECT_PATH);
  if (error || !data) {
    ratingsCache = [];
    return ratingsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      ratingsCache = [];
      return ratingsCache;
    }
    ratingsCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatServiceRatingRow);
    return ratingsCache;
  } catch {
    ratingsCache = [];
    return ratingsCache;
  }
}

async function saveRatingsToBucket(list: ServiceRatingRecord[]): Promise<void> {
  if (!supabase) return;
  const serialized = Buffer.from(JSON.stringify(list), 'utf8');
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(RATINGS_OBJECT_PATH, serialized, {
      contentType: 'application/json',
      upsert: true,
    });
  throwIfSupabaseError(error, 'save service ratings');
  ratingsCache = list;
}

function enqueueRatingWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = ratingWriteQueue.then(task);
  ratingWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listServiceRatings(): Promise<ServiceRatingRecord[]> {
  if (!supabase) {
    const rows = db
      .prepare('SELECT * FROM service_ratings ORDER BY updated_at DESC, rowid DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map(formatServiceRatingRow);
  }

  if (hasRatingsTable) {
    const { data, error } = await supabase
      .from('service_ratings')
      .select('*')
      .order('updated_at', { ascending: false });
    if (!error) {
      return (data || []).map((r) => formatServiceRatingRow(r as Record<string, unknown>));
    }
    if (isMissingTableError(error)) {
      hasRatingsTable = false;
    } else {
      throwIfSupabaseError(error, 'list service ratings');
    }
  }

  const items = await loadRatingsFromBucket(true);
  return [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getServiceRatingById(id: string): Promise<ServiceRatingRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM service_ratings WHERE id = ?')
      .get(trimmed) as Record<string, unknown> | undefined;
    return row ? formatServiceRatingRow(row) : null;
  }

  if (hasRatingsTable) {
    const { data, error } = await supabase
      .from('service_ratings')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatServiceRatingRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasRatingsTable = false;
    } else {
      throwIfSupabaseError(error, 'get service rating by id');
    }
  }

  const all = await loadRatingsFromBucket(true);
  return all.find((r) => r.id === trimmed) || null;
}

export async function getServiceRatingByUserId(userId: number): Promise<ServiceRatingRecord | null> {
  if (!Number.isFinite(userId) || userId <= 0) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM service_ratings WHERE user_id = ?')
      .get(userId) as Record<string, unknown> | undefined;
    return row ? formatServiceRatingRow(row) : null;
  }

  if (hasRatingsTable) {
    const { data, error } = await supabase
      .from('service_ratings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error) {
      return data ? formatServiceRatingRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasRatingsTable = false;
    } else {
      throwIfSupabaseError(error, 'get service rating by user');
    }
  }

  const all = await loadRatingsFromBucket(true);
  return all.find((r) => r.user_id === userId) || null;
}

export async function upsertServiceRating(input: {
  userId: number;
  userName: string;
  userEmail: string;
  rating: number;
  comment: string;
}): Promise<{ record: ServiceRatingRecord; isUpdate: boolean }> {
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)));
  const safeName = (input.userName || 'Customer').trim().slice(0, 100) || 'Customer';
  const safeEmail = (input.userEmail || '').trim().slice(0, 180);
  const safeComment = (input.comment || '').trim().slice(0, 500);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getServiceRatingByUserId(input.userId);
    if (existing) {
      db.prepare(
        `UPDATE service_ratings
         SET user_name = ?, user_email = ?, rating = ?, comment = ?, updated_at = ?
         WHERE user_id = ?`
      ).run(safeName, safeEmail, safeRating, safeComment, nowIso, input.userId);
      const updated = await getServiceRatingByUserId(input.userId);
      return { record: updated!, isUpdate: true };
    }
    const id = `rat_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const record: ServiceRatingRecord = {
      id,
      user_id: input.userId,
      user_name: safeName,
      user_email: safeEmail,
      rating: safeRating,
      comment: safeComment,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.prepare(
      `INSERT INTO service_ratings (
        id, user_id, user_name, user_email, rating, comment, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.id,
      record.user_id,
      record.user_name,
      record.user_email,
      record.rating,
      record.comment,
      record.created_at,
      record.updated_at
    );
    return { record, isUpdate: false };
  }

  if (hasRatingsTable) {
    const existing = await getServiceRatingByUserId(input.userId);
    if (existing) {
      const { data, error } = await supabase
        .from('service_ratings')
        .update({
          user_name: safeName,
          user_email: safeEmail,
          rating: safeRating,
          comment: safeComment,
          updated_at: nowIso,
        })
        .eq('user_id', input.userId)
        .select('*')
        .single();
      if (!error && data) {
        return { record: formatServiceRatingRow(data as Record<string, unknown>), isUpdate: true };
      }
      if (isMissingTableError(error)) {
        hasRatingsTable = false;
      } else {
        throwIfSupabaseError(error, 'update service rating');
      }
    } else {
      const id = `rat_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const { data, error } = await supabase
        .from('service_ratings')
        .insert({
          id,
          user_id: input.userId,
          user_name: safeName,
          user_email: safeEmail,
          rating: safeRating,
          comment: safeComment,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('*')
        .single();
      if (!error && data) {
        return { record: formatServiceRatingRow(data as Record<string, unknown>), isUpdate: false };
      }
      if (isMissingTableError(error)) {
        hasRatingsTable = false;
      } else {
        throwIfSupabaseError(error, 'create service rating');
      }
    }
  }

  return enqueueRatingWrite(async () => {
    const all = await loadRatingsFromBucket(true);
    const idx = all.findIndex((r) => r.user_id === input.userId);
    if (idx !== -1) {
      const updated: ServiceRatingRecord = {
        ...all[idx],
        user_name: safeName,
        user_email: safeEmail,
        rating: safeRating,
        comment: safeComment,
        updated_at: nowIso,
      };
      const nextList = [...all];
      nextList[idx] = updated;
      await saveRatingsToBucket(nextList);
      return { record: updated, isUpdate: true };
    }
    const id = `rat_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const created: ServiceRatingRecord = {
      id,
      user_id: input.userId,
      user_name: safeName,
      user_email: safeEmail,
      rating: safeRating,
      comment: safeComment,
      created_at: nowIso,
      updated_at: nowIso,
    };
    await saveRatingsToBucket([created, ...all]);
    return { record: created, isUpdate: false };
  });
}

export async function deleteServiceRatingById(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM service_ratings WHERE id = ?').run(trimmed);
    return Number(info.changes) > 0;
  }

  if (hasRatingsTable) {
    const { data, error } = await supabase
      .from('service_ratings')
      .delete()
      .eq('id', trimmed)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasRatingsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete service rating');
    }
  }

  return enqueueRatingWrite(async () => {
    const all = await loadRatingsFromBucket(true);
    const nextList = all.filter((r) => r.id !== trimmed);
    if (nextList.length === all.length) return false;
    await saveRatingsToBucket(nextList);
    return true;
  });
}

export async function deleteServiceRatingByUserId(userId: number): Promise<boolean> {
  if (!Number.isFinite(userId) || userId <= 0) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM service_ratings WHERE user_id = ?').run(userId);
    return Number(info.changes) > 0;
  }

  if (hasRatingsTable) {
    const { data, error } = await supabase
      .from('service_ratings')
      .delete()
      .eq('user_id', userId)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasRatingsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete own service rating');
    }
  }

  return enqueueRatingWrite(async () => {
    const all = await loadRatingsFromBucket(true);
    const nextList = all.filter((r) => r.user_id !== userId);
    if (nextList.length === all.length) return false;
    await saveRatingsToBucket(nextList);
    return true;
  });
}

// --- Management Systems (Admin-controlled Mega Dropdown; public read-only for active items) ---
function formatManagementSystemRow(row: Record<string, unknown>): ManagementSystemRecord {
  const status: ManagementSystemStatus =
    String(row.status || '').toLowerCase() === 'inactive' ? 'inactive' : 'active';
  const orderNum = Number(row.display_order);
  return {
    id: String(row.id),
    name: String(row.name || '').trim().slice(0, 100),
    description: String(row.description || '').trim().slice(0, 240),
    icon: String(row.icon || 'LayoutGrid').trim().slice(0, 2048) || 'LayoutGrid',
    destination_url: String(row.destination_url || '').trim().slice(0, 2048),
    status,
    display_order: Number.isFinite(orderNum) ? Math.max(0, Math.round(orderNum)) : 0,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

function sortManagementSystems(list: ManagementSystemRecord[]): ManagementSystemRecord[] {
  return [...list].sort((a, b) => {
    if (a.display_order !== b.display_order) return a.display_order - b.display_order;
    return a.created_at.localeCompare(b.created_at);
  });
}

async function loadManagementSystemsFromBucket(force = false): Promise<ManagementSystemRecord[]> {
  if (!supabase) return [];
  if (!force && managementSystemsCache) return managementSystemsCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(MANAGEMENT_SYSTEMS_OBJECT_PATH);
  if (error || !data) {
    managementSystemsCache = [];
    return managementSystemsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      managementSystemsCache = [];
      return managementSystemsCache;
    }
    managementSystemsCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatManagementSystemRow);
    return managementSystemsCache;
  } catch {
    managementSystemsCache = [];
    return managementSystemsCache;
  }
}

async function saveManagementSystemsToBucket(list: ManagementSystemRecord[]): Promise<void> {
  if (!supabase) return;
  const serialized = Buffer.from(JSON.stringify(list), 'utf8');
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(MANAGEMENT_SYSTEMS_OBJECT_PATH, serialized, {
      contentType: 'application/json',
      upsert: true,
    });
  throwIfSupabaseError(error, 'save management systems');
  managementSystemsCache = list;
}

function enqueueManagementSystemsWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = managementSystemsWriteQueue.then(task);
  managementSystemsWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listManagementSystems(options?: {
  activeOnly?: boolean;
}): Promise<ManagementSystemRecord[]> {
  const activeOnly = Boolean(options?.activeOnly);

  if (!supabase) {
    const rows = activeOnly
      ? (db
          .prepare(
            "SELECT * FROM management_systems WHERE status = 'active' ORDER BY display_order ASC, created_at ASC, rowid ASC"
          )
          .all() as Array<Record<string, unknown>>)
      : (db
          .prepare(
            'SELECT * FROM management_systems ORDER BY display_order ASC, created_at ASC, rowid ASC'
          )
          .all() as Array<Record<string, unknown>>);
    return rows.map(formatManagementSystemRow);
  }

  if (hasManagementSystemsTable) {
    let query = supabase
      .from('management_systems')
      .select('*')
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (activeOnly) {
      query = query.eq('status', 'active');
    }
    const { data, error } = await query;
    if (!error) {
      return (data || []).map((r) => formatManagementSystemRow(r as Record<string, unknown>));
    }
    if (isMissingTableError(error)) {
      hasManagementSystemsTable = false;
    } else {
      throwIfSupabaseError(error, 'list management systems');
    }
  }

  const all = await loadManagementSystemsFromBucket(true);
  const filtered = activeOnly ? all.filter((s) => s.status === 'active') : all;
  return sortManagementSystems(filtered);
}

export async function getManagementSystemById(id: string): Promise<ManagementSystemRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM management_systems WHERE id = ?')
      .get(trimmed) as Record<string, unknown> | undefined;
    return row ? formatManagementSystemRow(row) : null;
  }

  if (hasManagementSystemsTable) {
    const { data, error } = await supabase
      .from('management_systems')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatManagementSystemRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasManagementSystemsTable = false;
    } else {
      throwIfSupabaseError(error, 'get management system by id');
    }
  }

  const all = await loadManagementSystemsFromBucket(true);
  return all.find((s) => s.id === trimmed) || null;
}

export async function createManagementSystem(input: {
  name: string;
  description: string;
  icon: string;
  destination_url: string;
  status: ManagementSystemStatus;
  display_order?: number;
}): Promise<ManagementSystemRecord> {
  const nowIso = new Date().toISOString();
  const id = `ms_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const status: ManagementSystemStatus = input.status === 'inactive' ? 'inactive' : 'active';
  const providedOrder =
    typeof input.display_order === 'number' && Number.isFinite(input.display_order)
      ? Math.max(0, Math.round(input.display_order))
      : null;

  if (!supabase) {
    const orderVal =
      providedOrder !== null
        ? providedOrder
        : Number(
            (
              db
                .prepare('SELECT COALESCE(MAX(display_order), -1) + 1 AS next_order FROM management_systems')
                .get() as { next_order?: number } | undefined
            )?.next_order ?? 0
          );
    const record: ManagementSystemRecord = {
      id,
      name: input.name,
      description: input.description,
      icon: input.icon || 'LayoutGrid',
      destination_url: input.destination_url,
      status,
      display_order: orderVal,
      created_at: nowIso,
      updated_at: nowIso,
    };
    db.prepare(
      `INSERT INTO management_systems (
        id, name, description, icon, destination_url, status, display_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.id,
      record.name,
      record.description,
      record.icon,
      record.destination_url,
      record.status,
      record.display_order,
      record.created_at,
      record.updated_at
    );
    return record;
  }

  if (hasManagementSystemsTable) {
    let orderVal = providedOrder;
    if (orderVal === null) {
      const { data: maxRows } = await supabase
        .from('management_systems')
        .select('display_order')
        .order('display_order', { ascending: false })
        .limit(1);
      const top = maxRows && maxRows[0] ? Number((maxRows[0] as { display_order?: number }).display_order ?? -1) : -1;
      orderVal = Number.isFinite(top) ? top + 1 : 0;
    }
    const { data, error } = await supabase
      .from('management_systems')
      .insert({
        id,
        name: input.name,
        description: input.description,
        icon: input.icon || 'LayoutGrid',
        destination_url: input.destination_url,
        status,
        display_order: orderVal,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (!error && data) {
      return formatManagementSystemRow(data as Record<string, unknown>);
    }
    if (isMissingTableError(error)) {
      hasManagementSystemsTable = false;
    } else {
      throwIfSupabaseError(error, 'create management system');
    }
  }

  return enqueueManagementSystemsWrite(async () => {
    const all = await loadManagementSystemsFromBucket(true);
    const maxOrder = all.reduce((acc, s) => Math.max(acc, s.display_order), -1);
    const orderVal = providedOrder !== null ? providedOrder : maxOrder + 1;
    const created: ManagementSystemRecord = {
      id,
      name: input.name,
      description: input.description,
      icon: input.icon || 'LayoutGrid',
      destination_url: input.destination_url,
      status,
      display_order: orderVal,
      created_at: nowIso,
      updated_at: nowIso,
    };
    await saveManagementSystemsToBucket(sortManagementSystems([...all, created]));
    return created;
  });
}

export async function updateManagementSystem(
  id: string,
  input: Partial<{
    name: string;
    description: string;
    icon: string;
    destination_url: string;
    status: ManagementSystemStatus;
    display_order: number;
  }>
): Promise<ManagementSystemRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getManagementSystemById(trimmed);
    if (!existing) return null;
    const next: ManagementSystemRecord = {
      ...existing,
      name: input.name !== undefined ? input.name : existing.name,
      description: input.description !== undefined ? input.description : existing.description,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      destination_url:
        input.destination_url !== undefined ? input.destination_url : existing.destination_url,
      status:
        input.status !== undefined
          ? input.status === 'inactive'
            ? 'inactive'
            : 'active'
          : existing.status,
      display_order:
        input.display_order !== undefined && Number.isFinite(input.display_order)
          ? Math.max(0, Math.round(input.display_order))
          : existing.display_order,
      updated_at: nowIso,
    };
    db.prepare(
      `UPDATE management_systems
       SET name = ?, description = ?, icon = ?, destination_url = ?, status = ?, display_order = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      next.name,
      next.description,
      next.icon,
      next.destination_url,
      next.status,
      next.display_order,
      next.updated_at,
      trimmed
    );
    return next;
  }

  if (hasManagementSystemsTable) {
    const existing = await getManagementSystemById(trimmed);
    if (!existing) return null;
    const patch: Record<string, unknown> = { updated_at: nowIso };
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.icon !== undefined) patch.icon = input.icon;
    if (input.destination_url !== undefined) patch.destination_url = input.destination_url;
    if (input.status !== undefined) {
      patch.status = input.status === 'inactive' ? 'inactive' : 'active';
    }
    if (input.display_order !== undefined && Number.isFinite(input.display_order)) {
      patch.display_order = Math.max(0, Math.round(input.display_order));
    }
    const { data, error } = await supabase
      .from('management_systems')
      .update(patch)
      .eq('id', trimmed)
      .select('*')
      .maybeSingle();
    if (!error) {
      return data ? formatManagementSystemRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasManagementSystemsTable = false;
    } else {
      throwIfSupabaseError(error, 'update management system');
    }
  }

  return enqueueManagementSystemsWrite(async () => {
    const all = await loadManagementSystemsFromBucket(true);
    const idx = all.findIndex((s) => s.id === trimmed);
    if (idx === -1) return null;
    const existing = all[idx];
    const updated: ManagementSystemRecord = {
      ...existing,
      name: input.name !== undefined ? input.name : existing.name,
      description: input.description !== undefined ? input.description : existing.description,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      destination_url:
        input.destination_url !== undefined ? input.destination_url : existing.destination_url,
      status:
        input.status !== undefined
          ? input.status === 'inactive'
            ? 'inactive'
            : 'active'
          : existing.status,
      display_order:
        input.display_order !== undefined && Number.isFinite(input.display_order)
          ? Math.max(0, Math.round(input.display_order))
          : existing.display_order,
      updated_at: nowIso,
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveManagementSystemsToBucket(sortManagementSystems(nextList));
    return updated;
  });
}

export async function deleteManagementSystemById(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM management_systems WHERE id = ?').run(trimmed);
    return Number(info.changes) > 0;
  }

  if (hasManagementSystemsTable) {
    const { data, error } = await supabase
      .from('management_systems')
      .delete()
      .eq('id', trimmed)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasManagementSystemsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete management system');
    }
  }

  return enqueueManagementSystemsWrite(async () => {
    const all = await loadManagementSystemsFromBucket(true);
    const nextList = all.filter((s) => s.id !== trimmed);
    if (nextList.length === all.length) return false;
    await saveManagementSystemsToBucket(nextList);
    return true;
  });
}

export async function reorderManagementSystems(
  orderedIds: string[]
): Promise<ManagementSystemRecord[]> {
  const cleaned = orderedIds
    .map((id) => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);
  const uniqueIds = Array.from(new Set(cleaned));
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const tx = db.transaction((ids: string[]) => {
      const existingRows = db
        .prepare('SELECT id FROM management_systems ORDER BY display_order ASC, created_at ASC')
        .all() as Array<{ id: string }>;
      const existingIds = existingRows.map((r) => String(r.id));
      const existingSet = new Set(existingIds);
      const finalOrder = [
        ...ids.filter((id) => existingSet.has(id)),
        ...existingIds.filter((id) => !ids.includes(id)),
      ];
      const stmt = db.prepare(
        'UPDATE management_systems SET display_order = ?, updated_at = ? WHERE id = ?'
      );
      finalOrder.forEach((id, idx) => {
        stmt.run(idx, nowIso, id);
      });
    });
    tx(uniqueIds);
    return listManagementSystems();
  }

  if (hasManagementSystemsTable) {
    const current = await listManagementSystems();
    const existingIds = current.map((s) => s.id);
    const existingSet = new Set(existingIds);
    const finalOrder = [
      ...uniqueIds.filter((id) => existingSet.has(id)),
      ...existingIds.filter((id) => !uniqueIds.includes(id)),
    ];
    for (let i = 0; i < finalOrder.length; i++) {
      const { error } = await supabase
        .from('management_systems')
        .update({ display_order: i, updated_at: nowIso })
        .eq('id', finalOrder[i]);
      if (error) {
        if (isMissingTableError(error)) {
          hasManagementSystemsTable = false;
          break;
        }
        throwIfSupabaseError(error, 'reorder management systems');
      }
    }
    if (hasManagementSystemsTable) {
      return listManagementSystems();
    }
  }

  return enqueueManagementSystemsWrite(async () => {
    const all = sortManagementSystems(await loadManagementSystemsFromBucket(true));
    const orderMap = new Map<string, number>();
    let cursor = 0;
    const allIdsSet = new Set(all.map((s) => s.id));
    for (const id of uniqueIds) {
      if (allIdsSet.has(id) && !orderMap.has(id)) {
        orderMap.set(id, cursor++);
      }
    }
    for (const item of all) {
      if (!orderMap.has(item.id)) {
        orderMap.set(item.id, cursor++);
      }
    }
    const updated = sortManagementSystems(
      all.map((item) => ({
        ...item,
        display_order: orderMap.get(item.id) ?? item.display_order,
        updated_at: nowIso,
      }))
    );
    await saveManagementSystemsToBucket(updated);
    return updated;
  });
}

// --- Private Management System Integrations (API Keys & Webhook Callbacks) ---
function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function deriveEncryptionKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`webkino:api-key-enc:v1:${secret}`).digest();
}

function getEncryptionCandidateKeys(): Buffer[] {
  const keys: Buffer[] = [];
  const primary = (process.env.API_KEY_ENCRYPTION_SECRET || '').trim();
  const serviceRole = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (primary) keys.push(deriveEncryptionKey(primary));
  if (serviceRole && serviceRole !== primary) keys.push(deriveEncryptionKey(serviceRole));
  if (keys.length === 0) {
    // Local SQLite fallback without external env secrets: persist random 32-byte key inside app_meta
    // so keys stay encrypted at rest and remain readable across local server restarts.
    try {
      const existing = db
        .prepare("SELECT value FROM app_meta WHERE key = 'integration_keyring_v1'")
        .get() as { value: string } | undefined;
      let secret = existing?.value || '';
      if (!/^[a-f0-9]{64}$/.test(secret)) {
        secret = crypto.randomBytes(32).toString('hex');
        db.prepare(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('integration_keyring_v1', ?)"
        ).run(secret);
      }
      keys.push(deriveEncryptionKey(secret));
    } catch {
      keys.push(deriveEncryptionKey(crypto.randomBytes(32).toString('hex')));
    }
  }
  return keys;
}

function encryptStoredApiKey(rawKey: string): string {
  const key = getEncryptionCandidateKeys()[0];
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(rawKey, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc_v1:${iv.toString('base64url')}:${authTag.toString('base64url')}:${ciphertext.toString('base64url')}`;
}

function decryptStoredApiKey(encrypted: string): string | null {
  if (!encrypted || !encrypted.startsWith('enc_v1:')) return null;
  const parts = encrypted.split(':');
  if (parts.length !== 4) return null;
  const [, ivB64, tagB64, ctB64] = parts;
  if (!ivB64 || !tagB64 || !ctB64) return null;
  try {
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(ctB64, 'base64url');
    if (iv.length !== 12 || authTag.length !== 16) return null;
    for (const key of getEncryptionCandidateKeys()) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
        if (decrypted) return decrypted;
      } catch {
        // try next candidate key
      }
    }
    return null;
  } catch {
    return null;
  }
}

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    Boolean(error.message && error.message.includes('api_key_encrypted'))
  );
}

async function loadIntegrationSecretsFromBucket(force = false): Promise<Record<string, string>> {
  if (!supabase) return {};
  if (!force && integrationSecretsCache) return integrationSecretsCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(INTEGRATION_SECRETS_OBJECT_PATH);
  if (error || !data) {
    integrationSecretsCache = {};
    return integrationSecretsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    const out: Record<string, string> = {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'string' && v.startsWith('enc_v1:')) out[k] = v;
      }
    }
    integrationSecretsCache = out;
    return out;
  } catch {
    integrationSecretsCache = {};
    return {};
  }
}

async function setIntegrationSecretFallback(
  kind: 'system' | 'standalone',
  id: string,
  encryptedValue: string | null
): Promise<void> {
  if (!supabase) return;
  const client = supabase;
  const mapKey = `${kind}:${id}`;
  const run = integrationSecretsWriteQueue.then(async () => {
    const current = { ...(await loadIntegrationSecretsFromBucket(true)) };
    if (encryptedValue) {
      current[mapKey] = encryptedValue;
    } else {
      if (!(mapKey in current)) return;
      delete current[mapKey];
    }
    const serialized = Buffer.from(JSON.stringify(current), 'utf8');
    const { error } = await client.storage
      .from(META_BUCKET)
      .upload(INTEGRATION_SECRETS_OBJECT_PATH, serialized, {
        contentType: 'application/json',
        upsert: true,
      });
    if (!error) {
      integrationSecretsCache = current;
    } else {
      console.warn('[WebKino Supabase] Could not persist integration secret fallback:', error.message);
    }
  });
  integrationSecretsWriteQueue = run.catch(() => {});
  await run;
}

async function getIntegrationSecretFallback(
  kind: 'system' | 'standalone',
  id: string
): Promise<string> {
  if (!supabase) return '';
  const all = await loadIntegrationSecretsFromBucket(true);
  return all[`${kind}:${id}`] || '';
}

function formatIntegrationRow(row: Record<string, unknown>): ManagementSystemIntegrationRecord {
  return {
    management_system_id: String(row.management_system_id || ''),
    api_key_hash: String(row.api_key_hash || ''),
    api_key_prefix: String(row.api_key_prefix || '').slice(0, 24),
    api_key_encrypted: String(row.api_key_encrypted || ''),
    callback_url: String(row.callback_url || '').trim().slice(0, 2048),
    callback_secret: String(row.callback_secret || ''),
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

export function toPublicIntegration(
  record: ManagementSystemIntegrationRecord | null | undefined
): ManagementSystemIntegrationPublic | null {
  if (!record || !record.api_key_hash) return null;
  const hasRecoverable =
    Boolean(record.api_key_encrypted && decryptStoredApiKey(record.api_key_encrypted)) ||
    Boolean(
      supabase &&
        !hasSystemIntegrationEncryptedCol &&
        integrationSecretsCache?.[`system:${record.management_system_id}`]
    );
  return {
    has_key: true,
    has_recoverable_key: hasRecoverable,
    api_key_prefix: record.api_key_prefix,
    callback_url: record.callback_url,
    updated_at: record.updated_at,
  };
}

async function loadIntegrationsFromBucket(
  force = false
): Promise<ManagementSystemIntegrationRecord[]> {
  if (!supabase) return [];
  if (!force && systemIntegrationsCache) return systemIntegrationsCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(SYSTEM_INTEGRATIONS_OBJECT_PATH);
  if (error || !data) {
    systemIntegrationsCache = [];
    return systemIntegrationsCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      systemIntegrationsCache = [];
      return systemIntegrationsCache;
    }
    systemIntegrationsCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatIntegrationRow);
    return systemIntegrationsCache;
  } catch {
    systemIntegrationsCache = [];
    return systemIntegrationsCache;
  }
}

async function saveIntegrationsToBucket(
  list: ManagementSystemIntegrationRecord[]
): Promise<void> {
  if (!supabase) return;
  const serialized = Buffer.from(JSON.stringify(list), 'utf8');
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(SYSTEM_INTEGRATIONS_OBJECT_PATH, serialized, {
      contentType: 'application/json',
      upsert: true,
    });
  throwIfSupabaseError(error, 'save management system integrations');
  systemIntegrationsCache = list;
}

function enqueueIntegrationsWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = systemIntegrationsWriteQueue.then(task);
  systemIntegrationsWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listSystemIntegrations(): Promise<ManagementSystemIntegrationRecord[]> {
  if (!supabase) {
    const rows = db
      .prepare('SELECT * FROM management_system_integrations')
      .all() as Array<Record<string, unknown>>;
    return rows.map(formatIntegrationRow);
  }
  if (hasSystemIntegrationsTable) {
    const { data, error } = await supabase.from('management_system_integrations').select('*');
    if (!error) {
      return (data || []).map((r) => formatIntegrationRow(r as Record<string, unknown>));
    }
    if (isMissingTableError(error)) {
      hasSystemIntegrationsTable = false;
    } else {
      throwIfSupabaseError(error, 'list management system integrations');
    }
  }
  return loadIntegrationsFromBucket(true);
}

export async function getSystemIntegration(
  managementSystemId: string
): Promise<ManagementSystemIntegrationRecord | null> {
  const trimmed = managementSystemId.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM management_system_integrations WHERE management_system_id = ?')
      .get(trimmed) as Record<string, unknown> | undefined;
    return row ? formatIntegrationRow(row) : null;
  }
  if (hasSystemIntegrationsTable) {
    const { data, error } = await supabase
      .from('management_system_integrations')
      .select('*')
      .eq('management_system_id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatIntegrationRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasSystemIntegrationsTable = false;
    } else {
      throwIfSupabaseError(error, 'get management system integration');
    }
  }
  const all = await loadIntegrationsFromBucket(true);
  return all.find((item) => item.management_system_id === trimmed) || null;
}

export async function authenticateIntegrationByApiKey(
  rawApiKey: string
): Promise<{
  sourceId: string;
  sourceName: string;
  isStandalone: boolean;
  callbackUrl: string;
  callbackSecret: string;
  apiKeyPrefix: string;
} | null> {
  const trimmedKey = rawApiKey.trim();
  if (trimmedKey.length < 16 || trimmedKey.length > 256) return null;
  const incomingHashBuf = Buffer.from(hashApiKey(trimmedKey), 'hex');

  const integrations = await listSystemIntegrations();
  let matchedSystem: ManagementSystemIntegrationRecord | null = null;
  for (const item of integrations) {
    if (!/^[a-f0-9]{64}$/.test(item.api_key_hash)) continue;
    const storedBuf = Buffer.from(item.api_key_hash, 'hex');
    if (storedBuf.length === incomingHashBuf.length && crypto.timingSafeEqual(storedBuf, incomingHashBuf)) {
      matchedSystem = item;
    }
  }
  if (matchedSystem) {
    const system = await getManagementSystemById(matchedSystem.management_system_id);
    if (!system) return null;
    return {
      sourceId: system.id,
      sourceName: system.name,
      isStandalone: false,
      callbackUrl: matchedSystem.callback_url,
      callbackSecret: matchedSystem.callback_secret,
      apiKeyPrefix: matchedSystem.api_key_prefix,
    };
  }

  const standaloneKeys = await listStandaloneApiKeys();
  let matchedStandalone: StandaloneApiKeyRecord | null = null;
  for (const item of standaloneKeys) {
    if (!/^[a-f0-9]{64}$/.test(item.api_key_hash)) continue;
    const storedBuf = Buffer.from(item.api_key_hash, 'hex');
    if (storedBuf.length === incomingHashBuf.length && crypto.timingSafeEqual(storedBuf, incomingHashBuf)) {
      matchedStandalone = item;
    }
  }
  if (!matchedStandalone) return null;
  return {
    sourceId: matchedStandalone.id,
    sourceName: matchedStandalone.label || 'External System',
    isStandalone: true,
    callbackUrl: matchedStandalone.callback_url,
    callbackSecret: matchedStandalone.callback_secret,
    apiKeyPrefix: matchedStandalone.api_key_prefix,
  };
}

export async function upsertSystemIntegrationKey(input: {
  managementSystemId: string;
  callbackUrl?: string;
}): Promise<{
  integration: ManagementSystemIntegrationRecord;
  apiKey: string;
  callbackSecret: string;
}> {
  const trimmedId = input.managementSystemId.trim();
  const apiKey = `wk_ms_${crypto.randomBytes(24).toString('hex')}`;
  const callbackSecret = `wk_wh_${crypto.randomBytes(24).toString('hex')}`;
  const apiKeyHash = hashApiKey(apiKey);
  const apiKeyPrefix = `${apiKey.slice(0, 12)}...`;
  const apiKeyEncrypted = encryptStoredApiKey(apiKey);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getSystemIntegration(trimmedId);
    const nextCallbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : existing?.callback_url || '';
    const record: ManagementSystemIntegrationRecord = {
      management_system_id: trimmedId,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      api_key_encrypted: apiKeyEncrypted,
      callback_url: nextCallbackUrl,
      callback_secret: callbackSecret,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };
    if (existing) {
      db.prepare(
        `UPDATE management_system_integrations
         SET api_key_hash = ?, api_key_prefix = ?, api_key_encrypted = ?, callback_url = ?, callback_secret = ?, updated_at = ?
         WHERE management_system_id = ?`
      ).run(apiKeyHash, apiKeyPrefix, apiKeyEncrypted, nextCallbackUrl, callbackSecret, nowIso, trimmedId);
    } else {
      db.prepare(
        `INSERT INTO management_system_integrations (
          management_system_id, api_key_hash, api_key_prefix, api_key_encrypted, callback_url, callback_secret, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(trimmedId, apiKeyHash, apiKeyPrefix, apiKeyEncrypted, nextCallbackUrl, callbackSecret, nowIso, nowIso);
    }
    return { integration: record, apiKey, callbackSecret };
  }

  if (hasSystemIntegrationsTable) {
    const existing = await getSystemIntegration(trimmedId);
    const nextCallbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : existing?.callback_url || '';
    const payload: Record<string, unknown> = {
      management_system_id: trimmedId,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      callback_url: nextCallbackUrl,
      callback_secret: callbackSecret,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };
    if (hasSystemIntegrationEncryptedCol) {
      payload.api_key_encrypted = apiKeyEncrypted;
    }
    let { data, error } = await supabase
      .from('management_system_integrations')
      .upsert(payload, { onConflict: 'management_system_id' })
      .select('*')
      .single();
    if (error && isMissingColumnError(error)) {
      hasSystemIntegrationEncryptedCol = false;
      delete payload.api_key_encrypted;
      const retry = await supabase
        .from('management_system_integrations')
        .upsert(payload, { onConflict: 'management_system_id' })
        .select('*')
        .single();
      data = retry.data;
      error = retry.error;
    }
    if (!error && data) {
      if (!hasSystemIntegrationEncryptedCol) {
        await setIntegrationSecretFallback('system', trimmedId, apiKeyEncrypted);
      } else {
        await setIntegrationSecretFallback('system', trimmedId, null);
      }
      const formatted = formatIntegrationRow(data as Record<string, unknown>);
      if (!formatted.api_key_encrypted) formatted.api_key_encrypted = apiKeyEncrypted;
      return { integration: formatted, apiKey, callbackSecret };
    }
    if (isMissingTableError(error)) {
      hasSystemIntegrationsTable = false;
    } else {
      throwIfSupabaseError(error, 'upsert management system integration');
    }
  }

  const integration = await enqueueIntegrationsWrite(async () => {
    const all = await loadIntegrationsFromBucket(true);
    const existing = all.find((i) => i.management_system_id === trimmedId);
    const nextCallbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : existing?.callback_url || '';
    const record: ManagementSystemIntegrationRecord = {
      management_system_id: trimmedId,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      api_key_encrypted: apiKeyEncrypted,
      callback_url: nextCallbackUrl,
      callback_secret: callbackSecret,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };
    const nextList = [
      ...all.filter((i) => i.management_system_id !== trimmedId),
      record,
    ];
    await saveIntegrationsToBucket(nextList);
    return record;
  });
  return { integration, apiKey, callbackSecret };
}

export async function ensureSystemIntegrationKey(managementSystemId: string): Promise<{
  integration: ManagementSystemIntegrationRecord;
  apiKey: string | null;
  callbackSecret: string;
  created: boolean;
  isLegacy: boolean;
}> {
  const trimmedId = managementSystemId.trim();
  const existing = await getSystemIntegration(trimmedId);
  if (!existing) {
    const created = await upsertSystemIntegrationKey({ managementSystemId: trimmedId });
    return {
      integration: created.integration,
      apiKey: created.apiKey,
      callbackSecret: created.callbackSecret,
      created: true,
      isLegacy: false,
    };
  }
  let enc = existing.api_key_encrypted;
  if (!enc && supabase) {
    enc = await getIntegrationSecretFallback('system', trimmedId);
  }
  const decrypted = enc ? decryptStoredApiKey(enc) : null;
  return {
    integration: existing,
    apiKey: decrypted,
    callbackSecret: existing.callback_secret,
    created: false,
    isLegacy: !decrypted,
  };
}

export async function updateSystemIntegrationCallbackUrl(
  managementSystemId: string,
  callbackUrl: string
): Promise<ManagementSystemIntegrationRecord | null> {
  const trimmedId = managementSystemId.trim();
  const safeUrl = callbackUrl.trim();
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getSystemIntegration(trimmedId);
    if (!existing) return null;
    db.prepare(
      'UPDATE management_system_integrations SET callback_url = ?, updated_at = ? WHERE management_system_id = ?'
    ).run(safeUrl, nowIso, trimmedId);
    return { ...existing, callback_url: safeUrl, updated_at: nowIso };
  }
  if (hasSystemIntegrationsTable) {
    const { data, error } = await supabase
      .from('management_system_integrations')
      .update({ callback_url: safeUrl, updated_at: nowIso })
      .eq('management_system_id', trimmedId)
      .select('*')
      .maybeSingle();
    if (!error) {
      return data ? formatIntegrationRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasSystemIntegrationsTable = false;
    } else {
      throwIfSupabaseError(error, 'update management system callback url');
    }
  }
  return enqueueIntegrationsWrite(async () => {
    const all = await loadIntegrationsFromBucket(true);
    const idx = all.findIndex((i) => i.management_system_id === trimmedId);
    if (idx === -1) return null;
    const updated = { ...all[idx], callback_url: safeUrl, updated_at: nowIso };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveIntegrationsToBucket(nextList);
    return updated;
  });
}

export async function deleteSystemIntegration(managementSystemId: string): Promise<boolean> {
  const trimmedId = managementSystemId.trim();
  if (!trimmedId) return false;

  if (supabase) {
    await setIntegrationSecretFallback('system', trimmedId, null);
  }

  if (!supabase) {
    const info = db
      .prepare('DELETE FROM management_system_integrations WHERE management_system_id = ?')
      .run(trimmedId);
    return Number(info.changes) > 0;
  }
  if (hasSystemIntegrationsTable) {
    const { data, error } = await supabase
      .from('management_system_integrations')
      .delete()
      .eq('management_system_id', trimmedId)
      .select('management_system_id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasSystemIntegrationsTable = false;
    } else {
      throwIfSupabaseError(error, 'delete management system integration');
    }
  }
  return enqueueIntegrationsWrite(async () => {
    const all = await loadIntegrationsFromBucket(true);
    const nextList = all.filter((i) => i.management_system_id !== trimmedId);
    if (nextList.length === all.length) return false;
    await saveIntegrationsToBucket(nextList);
    return true;
  });
}

// --- Standalone API Keys (No Management System entry required) ---
function formatStandaloneApiKeyRow(row: Record<string, unknown>): StandaloneApiKeyRecord {
  return {
    id: String(row.id ?? ''),
    label: String(row.label ?? 'External System'),
    api_key_hash: String(row.api_key_hash ?? ''),
    api_key_prefix: String(row.api_key_prefix ?? ''),
    api_key_encrypted: String(row.api_key_encrypted ?? ''),
    callback_url: String(row.callback_url ?? ''),
    callback_secret: String(row.callback_secret ?? ''),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function toPublicStandaloneApiKey(
  record: StandaloneApiKeyRecord | null | undefined
): StandaloneApiKeyPublic | null {
  if (!record || !record.api_key_hash) return null;
  const hasRecoverable =
    Boolean(record.api_key_encrypted && decryptStoredApiKey(record.api_key_encrypted)) ||
    Boolean(
      supabase &&
        !hasStandaloneKeyEncryptedCol &&
        integrationSecretsCache?.[`standalone:${record.id}`]
    );
  return {
    id: record.id,
    label: record.label || 'External System',
    has_key: true,
    has_recoverable_key: hasRecoverable,
    api_key_prefix: record.api_key_prefix,
    callback_url: record.callback_url,
    updated_at: record.updated_at,
  };
}

async function loadStandaloneKeysFromBucket(force = false): Promise<StandaloneApiKeyRecord[]> {
  if (!supabase) return [];
  if (!force && standaloneApiKeysCache) return standaloneApiKeysCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(STANDALONE_API_KEYS_OBJECT_PATH);
  if (error || !data) {
    standaloneApiKeysCache = [];
    return standaloneApiKeysCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      standaloneApiKeysCache = [];
      return standaloneApiKeysCache;
    }
    standaloneApiKeysCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatStandaloneApiKeyRow);
    return standaloneApiKeysCache;
  } catch {
    standaloneApiKeysCache = [];
    return standaloneApiKeysCache;
  }
}

async function saveStandaloneKeysToBucket(list: StandaloneApiKeyRecord[]): Promise<void> {
  if (!supabase) return;
  const serialized = Buffer.from(JSON.stringify(list), 'utf8');
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(STANDALONE_API_KEYS_OBJECT_PATH, serialized, {
      contentType: 'application/json',
      upsert: true,
    });
  throwIfSupabaseError(error, 'save standalone api keys');
  standaloneApiKeysCache = list;
}

function enqueueStandaloneKeysWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = standaloneApiKeysWriteQueue.then(task);
  standaloneApiKeysWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listStandaloneApiKeys(): Promise<StandaloneApiKeyRecord[]> {
  if (!supabase) {
    const rows = db
      .prepare('SELECT * FROM standalone_api_keys ORDER BY updated_at DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map(formatStandaloneApiKeyRow);
  }
  if (hasStandaloneApiKeysTable) {
    const { data, error } = await supabase
      .from('standalone_api_keys')
      .select('*')
      .order('updated_at', { ascending: false });
    if (!error) {
      return (data || []).map((r) => formatStandaloneApiKeyRow(r as Record<string, unknown>));
    }
    if (isMissingTableError(error)) {
      hasStandaloneApiKeysTable = false;
    } else {
      throwIfSupabaseError(error, 'list standalone api keys');
    }
  }
  return loadStandaloneKeysFromBucket(true);
}

export async function getStandaloneApiKey(id: string): Promise<StandaloneApiKeyRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM standalone_api_keys WHERE id = ?')
      .get(trimmed) as Record<string, unknown> | undefined;
    return row ? formatStandaloneApiKeyRow(row) : null;
  }
  if (hasStandaloneApiKeysTable) {
    const { data, error } = await supabase
      .from('standalone_api_keys')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatStandaloneApiKeyRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasStandaloneApiKeysTable = false;
    } else {
      throwIfSupabaseError(error, 'get standalone api key');
    }
  }
  const all = await loadStandaloneKeysFromBucket(true);
  return all.find((item) => item.id === trimmed) || null;
}

export async function upsertStandaloneApiKey(input: {
  id?: string;
  label?: string;
  callbackUrl?: string;
}): Promise<{
  record: StandaloneApiKeyRecord;
  apiKey: string;
  callbackSecret: string;
}> {
  const keyId = (input.id || 'general').trim() || 'general';
  const apiKey = `wk_ms_${crypto.randomBytes(24).toString('hex')}`;
  const callbackSecret = `wk_wh_${crypto.randomBytes(24).toString('hex')}`;
  const apiKeyHash = hashApiKey(apiKey);
  const apiKeyPrefix = `${apiKey.slice(0, 12)}...`;
  const apiKeyEncrypted = encryptStoredApiKey(apiKey);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getStandaloneApiKey(keyId);
    const nextLabel =
      input.label !== undefined && input.label.trim()
        ? input.label.trim().slice(0, 80)
        : existing?.label || 'External System';
    const nextCallbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : existing?.callback_url || '';
    const record: StandaloneApiKeyRecord = {
      id: keyId,
      label: nextLabel,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      api_key_encrypted: apiKeyEncrypted,
      callback_url: nextCallbackUrl,
      callback_secret: callbackSecret,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };
    if (existing) {
      db.prepare(
        `UPDATE standalone_api_keys
         SET label = ?, api_key_hash = ?, api_key_prefix = ?, api_key_encrypted = ?, callback_url = ?, callback_secret = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextLabel, apiKeyHash, apiKeyPrefix, apiKeyEncrypted, nextCallbackUrl, callbackSecret, nowIso, keyId);
    } else {
      db.prepare(
        `INSERT INTO standalone_api_keys (
          id, label, api_key_hash, api_key_prefix, api_key_encrypted, callback_url, callback_secret, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(keyId, nextLabel, apiKeyHash, apiKeyPrefix, apiKeyEncrypted, nextCallbackUrl, callbackSecret, nowIso, nowIso);
    }
    return { record, apiKey, callbackSecret };
  }

  if (hasStandaloneApiKeysTable) {
    const existing = await getStandaloneApiKey(keyId);
    const nextLabel =
      input.label !== undefined && input.label.trim()
        ? input.label.trim().slice(0, 80)
        : existing?.label || 'External System';
    const nextCallbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : existing?.callback_url || '';
    const payload: Record<string, unknown> = {
      id: keyId,
      label: nextLabel,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      callback_url: nextCallbackUrl,
      callback_secret: callbackSecret,
      updated_at: nowIso,
    };
    if (hasStandaloneKeyEncryptedCol) {
      payload.api_key_encrypted = apiKeyEncrypted;
    }
    let { data, error } = await supabase
      .from('standalone_api_keys')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();
    if (error && isMissingColumnError(error)) {
      hasStandaloneKeyEncryptedCol = false;
      delete payload.api_key_encrypted;
      const retry = await supabase
        .from('standalone_api_keys')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();
      data = retry.data;
      error = retry.error;
    }
    if (!error && data) {
      if (!hasStandaloneKeyEncryptedCol) {
        await setIntegrationSecretFallback('standalone', keyId, apiKeyEncrypted);
      } else {
        await setIntegrationSecretFallback('standalone', keyId, null);
      }
      const formatted = formatStandaloneApiKeyRow(data as Record<string, unknown>);
      if (!formatted.api_key_encrypted) formatted.api_key_encrypted = apiKeyEncrypted;
      return { record: formatted, apiKey, callbackSecret };
    }
    if (isMissingTableError(error)) {
      hasStandaloneApiKeysTable = false;
    } else {
      throwIfSupabaseError(error, 'upsert standalone api key');
    }
  }

  return enqueueStandaloneKeysWrite(async () => {
    const all = await loadStandaloneKeysFromBucket(true);
    const idx = all.findIndex((i) => i.id === keyId);
    const existing = idx >= 0 ? all[idx] : undefined;
    const nextLabel =
      input.label !== undefined && input.label.trim()
        ? input.label.trim().slice(0, 80)
        : existing?.label || 'External System';
    const nextCallbackUrl =
      input.callbackUrl !== undefined ? input.callbackUrl.trim() : existing?.callback_url || '';
    const record: StandaloneApiKeyRecord = {
      id: keyId,
      label: nextLabel,
      api_key_hash: apiKeyHash,
      api_key_prefix: apiKeyPrefix,
      api_key_encrypted: apiKeyEncrypted,
      callback_url: nextCallbackUrl,
      callback_secret: callbackSecret,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
    };
    const nextList = idx >= 0 ? all.map((i, n) => (n === idx ? record : i)) : [record, ...all];
    await saveStandaloneKeysToBucket(nextList);
    return { record, apiKey, callbackSecret };
  });
}

export async function ensureStandaloneApiKey(
  id?: string,
  label?: string
): Promise<{
  record: StandaloneApiKeyRecord;
  apiKey: string | null;
  callbackSecret: string;
  created: boolean;
  isLegacy: boolean;
}> {
  const keyId = (id || 'general').trim() || 'general';
  const existing = await getStandaloneApiKey(keyId);
  if (!existing) {
    const created = await upsertStandaloneApiKey({ id: keyId, label });
    return {
      record: created.record,
      apiKey: created.apiKey,
      callbackSecret: created.callbackSecret,
      created: true,
      isLegacy: false,
    };
  }
  let enc = existing.api_key_encrypted;
  if (!enc && supabase) {
    enc = await getIntegrationSecretFallback('standalone', keyId);
  }
  const decrypted = enc ? decryptStoredApiKey(enc) : null;
  return {
    record: existing,
    apiKey: decrypted,
    callbackSecret: existing.callback_secret,
    created: false,
    isLegacy: !decrypted,
  };
}

export async function updateStandaloneApiKeyMeta(
  id: string,
  patch: { label?: string; callbackUrl?: string }
): Promise<StandaloneApiKeyRecord | null> {
  const keyId = id.trim();
  if (!keyId) return null;
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getStandaloneApiKey(keyId);
    if (!existing) return null;
    const nextLabel =
      patch.label !== undefined && patch.label.trim()
        ? patch.label.trim().slice(0, 80)
        : existing.label;
    const nextCallbackUrl =
      patch.callbackUrl !== undefined ? patch.callbackUrl.trim() : existing.callback_url;
    db.prepare(
      'UPDATE standalone_api_keys SET label = ?, callback_url = ?, updated_at = ? WHERE id = ?'
    ).run(nextLabel, nextCallbackUrl, nowIso, keyId);
    return { ...existing, label: nextLabel, callback_url: nextCallbackUrl, updated_at: nowIso };
  }

  if (hasStandaloneApiKeysTable) {
    const existing = await getStandaloneApiKey(keyId);
    if (!existing) return null;
    const nextLabel =
      patch.label !== undefined && patch.label.trim()
        ? patch.label.trim().slice(0, 80)
        : existing.label;
    const nextCallbackUrl =
      patch.callbackUrl !== undefined ? patch.callbackUrl.trim() : existing.callback_url;
    const { data, error } = await supabase
      .from('standalone_api_keys')
      .update({ label: nextLabel, callback_url: nextCallbackUrl, updated_at: nowIso })
      .eq('id', keyId)
      .select('*')
      .maybeSingle();
    if (!error) {
      return data ? formatStandaloneApiKeyRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasStandaloneApiKeysTable = false;
    } else {
      throwIfSupabaseError(error, 'update standalone api key');
    }
  }

  return enqueueStandaloneKeysWrite(async () => {
    const all = await loadStandaloneKeysFromBucket(true);
    const idx = all.findIndex((i) => i.id === keyId);
    if (idx === -1) return null;
    const existing = all[idx];
    const nextLabel =
      patch.label !== undefined && patch.label.trim()
        ? patch.label.trim().slice(0, 80)
        : existing.label;
    const nextCallbackUrl =
      patch.callbackUrl !== undefined ? patch.callbackUrl.trim() : existing.callback_url;
    const updated = {
      ...existing,
      label: nextLabel,
      callback_url: nextCallbackUrl,
      updated_at: nowIso,
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveStandaloneKeysToBucket(nextList);
    return updated;
  });
}

export async function deleteStandaloneApiKey(id: string): Promise<boolean> {
  const keyId = id.trim();
  if (!keyId) return false;

  if (supabase) {
    await setIntegrationSecretFallback('standalone', keyId, null);
  }

  if (!supabase) {
    const info = db.prepare('DELETE FROM standalone_api_keys WHERE id = ?').run(keyId);
    return Number(info.changes) > 0;
  }
  if (hasStandaloneApiKeysTable) {
    const { data, error } = await supabase
      .from('standalone_api_keys')
      .delete()
      .eq('id', keyId)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasStandaloneApiKeysTable = false;
    } else {
      throwIfSupabaseError(error, 'delete standalone api key');
    }
  }
  return enqueueStandaloneKeysWrite(async () => {
    const all = await loadStandaloneKeysFromBucket(true);
    const nextList = all.filter((i) => i.id !== keyId);
    if (nextList.length === all.length) return false;
    await saveStandaloneKeysToBucket(nextList);
    return true;
  });
}

export async function getAnyIntegrationCallback(
  sourceId: string
): Promise<{ callback_url: string; callback_secret: string } | null> {
  const sysInteg = await getSystemIntegration(sourceId);
  if (sysInteg) {
    return { callback_url: sysInteg.callback_url, callback_secret: sysInteg.callback_secret };
  }
  const standalone = await getStandaloneApiKey(sourceId);
  if (standalone) {
    return { callback_url: standalone.callback_url, callback_secret: standalone.callback_secret };
  }
  return null;
}

// --- External Orders (Received from connected Management Systems) ---
function parseMetadataJson(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function formatExternalOrderRow(row: Record<string, unknown>): ExternalOrderRecord {
  const rawStatus = String(row.status || 'pending').toLowerCase();
  const status: ExternalOrderStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  const rawCb = String(row.callback_status || 'none').toLowerCase();
  const callback_status: ExternalOrderCallbackStatus =
    rawCb === 'sent' || rawCb === 'failed' || rawCb === 'skipped' ? rawCb : 'none';
  const numAmount = Number(row.amount);
  return {
    id: String(row.id),
    management_system_id: String(row.management_system_id || ''),
    management_system_name: String(row.management_system_name || '').trim().slice(0, 100),
    external_order_id: String(row.external_order_id || '').trim().slice(0, 120),
    customer_name: String(row.customer_name || '').trim().slice(0, 120),
    customer_email: String(row.customer_email || '').trim().slice(0, 180),
    customer_phone: String(row.customer_phone || '').trim().slice(0, 60),
    plan_name: String(row.plan_name || '').trim().slice(0, 160),
    amount: Number.isFinite(numAmount) ? Math.max(0, numAmount) : 0,
    currency: String(row.currency || 'BDT').trim().toUpperCase().slice(0, 10) || 'BDT',
    payment_method: String(row.payment_method || '').trim().slice(0, 40),
    sender_number: String(row.sender_number || '').trim().slice(0, 60),
    trx_id: String(row.trx_id || '').trim().slice(0, 100),
    customer_notes: String(row.customer_notes || '').trim().slice(0, 500),
    metadata_json: parseMetadataJson(row.metadata_json),
    status,
    admin_notes: String(row.admin_notes || '').trim().slice(0, 500),
    callback_status,
    callback_last_error: String(row.callback_last_error || '').trim().slice(0, 300),
    callback_sent_at: row.callback_sent_at ? String(row.callback_sent_at) : null,
    reviewed_by_name: String(row.reviewed_by_name || '').trim().slice(0, 100),
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

async function loadExternalOrdersFromBucket(force = false): Promise<ExternalOrderRecord[]> {
  if (!supabase) return [];
  if (!force && externalOrdersCache) return externalOrdersCache;
  const { data, error } = await supabase.storage
    .from(META_BUCKET)
    .download(EXTERNAL_ORDERS_OBJECT_PATH);
  if (error || !data) {
    externalOrdersCache = [];
    return externalOrdersCache;
  }
  try {
    const parsed = JSON.parse(await data.text());
    if (!Array.isArray(parsed)) {
      externalOrdersCache = [];
      return externalOrdersCache;
    }
    externalOrdersCache = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(formatExternalOrderRow);
    return externalOrdersCache;
  } catch {
    externalOrdersCache = [];
    return externalOrdersCache;
  }
}

async function saveExternalOrdersToBucket(list: ExternalOrderRecord[]): Promise<void> {
  if (!supabase) return;
  const serialized = Buffer.from(JSON.stringify(list), 'utf8');
  const { error } = await supabase.storage
    .from(META_BUCKET)
    .upload(EXTERNAL_ORDERS_OBJECT_PATH, serialized, {
      contentType: 'application/json',
      upsert: true,
    });
  throwIfSupabaseError(error, 'save external orders');
  externalOrdersCache = list;
}

function enqueueExternalOrdersWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = externalOrdersWriteQueue.then(task);
  externalOrdersWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function listExternalOrders(options?: {
  status?: ExternalOrderStatus;
  managementSystemId?: string;
}): Promise<ExternalOrderRecord[]> {
  if (!supabase) {
    let sql = 'SELECT * FROM external_orders WHERE 1=1';
    const params: unknown[] = [];
    if (options?.status) {
      sql += ' AND status = ?';
      params.push(options.status);
    }
    if (options?.managementSystemId) {
      sql += ' AND management_system_id = ?';
      params.push(options.managementSystemId);
    }
    sql += ' ORDER BY created_at DESC, rowid DESC';
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map(formatExternalOrderRow);
  }

  if (hasExternalOrdersTable) {
    let query = supabase
      .from('external_orders')
      .select('*')
      .order('created_at', { ascending: false });
    if (options?.status) query = query.eq('status', options.status);
    if (options?.managementSystemId) {
      query = query.eq('management_system_id', options.managementSystemId);
    }
    const { data, error } = await query;
    if (!error) {
      return (data || []).map((r) => formatExternalOrderRow(r as Record<string, unknown>));
    }
    if (isMissingTableError(error)) {
      hasExternalOrdersTable = false;
    } else {
      throwIfSupabaseError(error, 'list external orders');
    }
  }

  let items = await loadExternalOrdersFromBucket(true);
  if (options?.status) items = items.filter((o) => o.status === options.status);
  if (options?.managementSystemId) {
    items = items.filter((o) => o.management_system_id === options.managementSystemId);
  }
  return [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getExternalOrderById(id: string): Promise<ExternalOrderRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;

  if (!supabase) {
    const row = db
      .prepare('SELECT * FROM external_orders WHERE id = ?')
      .get(trimmed) as Record<string, unknown> | undefined;
    return row ? formatExternalOrderRow(row) : null;
  }
  if (hasExternalOrdersTable) {
    const { data, error } = await supabase
      .from('external_orders')
      .select('*')
      .eq('id', trimmed)
      .maybeSingle();
    if (!error) {
      return data ? formatExternalOrderRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasExternalOrdersTable = false;
    } else {
      throwIfSupabaseError(error, 'get external order by id');
    }
  }
  const all = await loadExternalOrdersFromBucket(true);
  return all.find((o) => o.id === trimmed) || null;
}

export async function getExternalOrderBySystemAndExternalId(
  managementSystemId: string,
  externalOrderId: string
): Promise<ExternalOrderRecord | null> {
  const sysId = managementSystemId.trim();
  const extId = externalOrderId.trim();
  if (!sysId || !extId) return null;

  if (!supabase) {
    const row = db
      .prepare(
        'SELECT * FROM external_orders WHERE management_system_id = ? AND external_order_id = ?'
      )
      .get(sysId, extId) as Record<string, unknown> | undefined;
    return row ? formatExternalOrderRow(row) : null;
  }
  if (hasExternalOrdersTable) {
    const { data, error } = await supabase
      .from('external_orders')
      .select('*')
      .eq('management_system_id', sysId)
      .eq('external_order_id', extId)
      .maybeSingle();
    if (!error) {
      return data ? formatExternalOrderRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasExternalOrdersTable = false;
    } else {
      throwIfSupabaseError(error, 'get external order by external id');
    }
  }
  const all = await loadExternalOrdersFromBucket(true);
  return (
    all.find((o) => o.management_system_id === sysId && o.external_order_id === extId) || null
  );
}

export async function createExternalOrder(input: {
  management_system_id: string;
  management_system_name: string;
  external_order_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  plan_name: string;
  amount: number;
  currency: string;
  payment_method: string;
  sender_number: string;
  trx_id: string;
  customer_notes: string;
  metadata_json: Record<string, unknown>;
}): Promise<{ record: ExternalOrderRecord; duplicate: boolean }> {
  const existing = await getExternalOrderBySystemAndExternalId(
    input.management_system_id,
    input.external_order_id
  );
  if (existing) {
    return { record: existing, duplicate: true };
  }

  const nowIso = new Date().toISOString();
  const id = `exo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const record: ExternalOrderRecord = {
    id,
    management_system_id: input.management_system_id,
    management_system_name: input.management_system_name,
    external_order_id: input.external_order_id,
    customer_name: input.customer_name,
    customer_email: input.customer_email,
    customer_phone: input.customer_phone,
    plan_name: input.plan_name,
    amount: input.amount,
    currency: input.currency || 'BDT',
    payment_method: input.payment_method,
    sender_number: input.sender_number,
    trx_id: input.trx_id,
    customer_notes: input.customer_notes,
    metadata_json: input.metadata_json,
    status: 'pending',
    admin_notes: '',
    callback_status: 'none',
    callback_last_error: '',
    callback_sent_at: null,
    reviewed_by_name: '',
    reviewed_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (!supabase) {
    db.prepare(
      `INSERT INTO external_orders (
        id, management_system_id, management_system_name, external_order_id,
        customer_name, customer_email, customer_phone, plan_name, amount, currency,
        payment_method, sender_number, trx_id, customer_notes, metadata_json,
        status, admin_notes, callback_status, callback_last_error, callback_sent_at,
        reviewed_by_name, reviewed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      record.id,
      record.management_system_id,
      record.management_system_name,
      record.external_order_id,
      record.customer_name,
      record.customer_email,
      record.customer_phone,
      record.plan_name,
      record.amount,
      record.currency,
      record.payment_method,
      record.sender_number,
      record.trx_id,
      record.customer_notes,
      JSON.stringify(record.metadata_json || {}),
      record.status,
      record.admin_notes,
      record.callback_status,
      record.callback_last_error,
      record.callback_sent_at,
      record.reviewed_by_name,
      record.reviewed_at,
      record.created_at,
      record.updated_at
    );
    return { record, duplicate: false };
  }

  if (hasExternalOrdersTable) {
    const { data, error } = await supabase
      .from('external_orders')
      .insert({
        id: record.id,
        management_system_id: record.management_system_id,
        management_system_name: record.management_system_name,
        external_order_id: record.external_order_id,
        customer_name: record.customer_name,
        customer_email: record.customer_email,
        customer_phone: record.customer_phone,
        plan_name: record.plan_name,
        amount: record.amount,
        currency: record.currency,
        payment_method: record.payment_method,
        sender_number: record.sender_number,
        trx_id: record.trx_id,
        customer_notes: record.customer_notes,
        metadata_json: record.metadata_json,
        status: record.status,
        admin_notes: record.admin_notes,
        callback_status: record.callback_status,
        callback_last_error: record.callback_last_error,
        callback_sent_at: record.callback_sent_at,
        reviewed_by_name: record.reviewed_by_name,
        reviewed_at: record.reviewed_at,
        created_at: record.created_at,
        updated_at: record.updated_at,
      })
      .select('*')
      .single();
    if (!error && data) {
      return {
        record: formatExternalOrderRow(data as Record<string, unknown>),
        duplicate: false,
      };
    }
    if (error?.code === '23505') {
      const dupe = await getExternalOrderBySystemAndExternalId(
        input.management_system_id,
        input.external_order_id
      );
      if (dupe) return { record: dupe, duplicate: true };
    }
    if (isMissingTableError(error)) {
      hasExternalOrdersTable = false;
    } else {
      throwIfSupabaseError(error, 'create external order');
    }
  }

  return enqueueExternalOrdersWrite(async () => {
    const all = await loadExternalOrdersFromBucket(true);
    const dupe = all.find(
      (o) =>
        o.management_system_id === input.management_system_id &&
        o.external_order_id === input.external_order_id
    );
    if (dupe) return { record: dupe, duplicate: true };
    await saveExternalOrdersToBucket([record, ...all]);
    return { record, duplicate: false };
  });
}

export async function updateExternalOrder(
  id: string,
  patch: Partial<{
    status: ExternalOrderStatus;
    admin_notes: string;
    callback_status: ExternalOrderCallbackStatus;
    callback_last_error: string;
    callback_sent_at: string | null;
    reviewed_by_name: string;
    reviewed_at: string | null;
  }>
): Promise<ExternalOrderRecord | null> {
  const trimmed = id.trim();
  if (!trimmed) return null;
  const nowIso = new Date().toISOString();

  if (!supabase) {
    const existing = await getExternalOrderById(trimmed);
    if (!existing) return null;
    const next: ExternalOrderRecord = {
      ...existing,
      ...patch,
      updated_at: nowIso,
    };
    db.prepare(
      `UPDATE external_orders
       SET status = ?, admin_notes = ?, callback_status = ?, callback_last_error = ?,
           callback_sent_at = ?, reviewed_by_name = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      next.status,
      next.admin_notes,
      next.callback_status,
      next.callback_last_error,
      next.callback_sent_at,
      next.reviewed_by_name,
      next.reviewed_at,
      next.updated_at,
      trimmed
    );
    return next;
  }

  if (hasExternalOrdersTable) {
    const { data, error } = await supabase
      .from('external_orders')
      .update({ ...patch, updated_at: nowIso })
      .eq('id', trimmed)
      .select('*')
      .maybeSingle();
    if (!error) {
      return data ? formatExternalOrderRow(data as Record<string, unknown>) : null;
    }
    if (isMissingTableError(error)) {
      hasExternalOrdersTable = false;
    } else {
      throwIfSupabaseError(error, 'update external order');
    }
  }

  return enqueueExternalOrdersWrite(async () => {
    const all = await loadExternalOrdersFromBucket(true);
    const idx = all.findIndex((o) => o.id === trimmed);
    if (idx === -1) return null;
    const updated: ExternalOrderRecord = {
      ...all[idx],
      ...patch,
      updated_at: nowIso,
    };
    const nextList = [...all];
    nextList[idx] = updated;
    await saveExternalOrdersToBucket(nextList);
    return updated;
  });
}

export async function deleteExternalOrderById(id: string): Promise<boolean> {
  const trimmed = id.trim();
  if (!trimmed) return false;

  if (!supabase) {
    const info = db.prepare('DELETE FROM external_orders WHERE id = ?').run(trimmed);
    return Number(info.changes) > 0;
  }
  if (hasExternalOrdersTable) {
    const { data, error } = await supabase
      .from('external_orders')
      .delete()
      .eq('id', trimmed)
      .select('id');
    if (!error) {
      return Boolean(data && data.length > 0);
    }
    if (isMissingTableError(error)) {
      hasExternalOrdersTable = false;
    } else {
      throwIfSupabaseError(error, 'delete external order');
    }
  }
  return enqueueExternalOrdersWrite(async () => {
    const all = await loadExternalOrdersFromBucket(true);
    const nextList = all.filter((o) => o.id !== trimmed);
    if (nextList.length === all.length) return false;
    await saveExternalOrdersToBucket(nextList);
    return true;
  });
}



