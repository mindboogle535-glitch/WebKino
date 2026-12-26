import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  hashPassword,
  verifyPassword,
  hashSessionToken,
  generateLicenseKey,
  UPLOADS_DIR,
  type OrderStatus,
  type TemplateCategory,
  type PaymentMethod,
  type PackageType,
  type TicketStatus,
} from './server/db.js';
import {
  initStore,
  getStorageMode,
  getMeta,
  setMetaEntries,
  getUserByEmail,
  createUser,
  createSessionRecord,
  createSubAdminSessionRecord,
  getSessionUserByHash,
  deleteSessionRecord,
  deleteSessionsForSubAdmin,
  listSubAdmins,
  getSubAdminById,
  getSubAdminByUserId,
  getSubAdminByFirebaseUid,
  createSubAdmin,
  updateSubAdmin,
  deleteSubAdmin,
  toPublicSubAdmin,
  appendActivityLog,
  listActivityLogs,
  deleteActivityLogById,
  deleteActivityLogs,
  listPublicTemplates,
  getPublicTemplateBySlug,
  getRawTemplateById,
  templateSlugExists,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  dismissDeletedNotice,
  saveUploadedImage,
  getRemoteUploadUrl,
  listOrdersByUser,
  createOrder,
  getOrderForSetup,
  updateOrderSetup,
  getOrderForDownload,
  consumeOrderDownload,
  getOrderForAdminUpdate,
  updateOrderAdmin,
  deleteOrderById,
  listTicketsByUser,
  createTicket,
  getTicketOwner,
  replyToTicket,
  updateTicketStatus,
  getAdminOverview,
  listCoupons,
  getCouponById,
  getCouponByCode,
  createCoupon,
  updateCoupon,
  deleteCoupon,
  incrementCouponUsage,
  listServiceRatings,
  getServiceRatingById,
  upsertServiceRating,
  deleteServiceRatingById,
  deleteServiceRatingByUserId,
  listManagementSystems,
  getManagementSystemById,
  createManagementSystem,
  updateManagementSystem,
  deleteManagementSystemById,
  reorderManagementSystems,
  listSystemIntegrations,
  getSystemIntegration,
  toPublicIntegration,
  authenticateIntegrationByApiKey,
  upsertSystemIntegrationKey,
  ensureSystemIntegrationKey,
  updateSystemIntegrationCallbackUrl,
  deleteSystemIntegration,
  listStandaloneApiKeys,
  getStandaloneApiKey,
  toPublicStandaloneApiKey,
  upsertStandaloneApiKey,
  ensureStandaloneApiKey,
  updateStandaloneApiKeyMeta,
  deleteStandaloneApiKey,
  getAnyIntegrationCallback,
  listExternalOrders,
  getExternalOrderById,
  getExternalOrderBySystemAndExternalId,
  createExternalOrder,
  updateExternalOrder,
  deleteExternalOrderById,
  parseStringArray,
  StoreError,
  type ActivityAction,
  type ActivityEntityType,
  type AuthUser,
  type ManagementSystemStatus,
  type ExternalOrderStatus,
} from './server/store.js';
import {
  deliverOrderStatusWebhook,
  isValidCallbackUrlFormat,
} from './server/webhook.js';
import { generateTemplateZip } from './server/zipGenerator.js';
import { verifyFirebaseIdToken } from './server/verifyFirebaseToken.js';
import {
  FirebaseSubAdminError,
  buildMappedSubAdminEmail,
  createFirebaseSubAdminUser,
  isReservedSubAdminEmail,
  setFirebaseSubAdminDisabled,
  deleteFirebaseSubAdminUser,
  updateFirebaseSubAdminPassword,
  verifyFirebaseSubAdminPassword,
} from './server/firebaseAuth.js';
import {
  fetchGitHubRepoZip,
  isGitHubTokenConfigured,
  isValidGitHubRef,
  isValidGitHubRepo,
  normalizeGitHubRepo,
} from './server/githubZip.js';
import {
  ChatbotError,
  generateWebKinoChatReply,
  sanitizeChatHistory,
  type ChatbotContextSnapshot,
} from './server/webkinoChatbot.js';
import {
  appendChatExchange,
  clearAllChatConversations,
  deleteChatConversation,
  isValidChatSessionId,
  listChatConversations,
  normalizeChatSessionId,
  startChatLogAutoCleanup,
} from './server/chatLogsStore.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE = 'webkino_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_TEMPLATE_IMAGES = 5;
const DEFAULT_TEMPLATE_IMAGE = '/src/assets/images/template_fashion_store_1797667002912.jpg';
const DEFAULT_OWNER_SIGNATURE_URL = '/assets/aistudio/Elegant_Jakariya_Signature_407283e5.png';
const APPROVED_STATUSES = new Set<OrderStatus>(['verified', 'delivered', 'in_progress', 'live']);
const ALL_ORDER_STATUSES = new Set<OrderStatus>([
  'pending',
  'verified',
  'delivered',
  'in_progress',
  'live',
  'rejected',
]);
const CATEGORIES = new Set<TemplateCategory>(['fashion', 'electronics', 'grocery', 'cosmetics']);
const PAYMENT_METHODS = new Set<PaymentMethod>(['bkash', 'nagad']);

interface AuthedRequest extends Request {
  user?: AuthUser;
}

type AsyncRouteHandler = (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void>;

function asyncHandler(fn: AsyncRouteHandler) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function isSafeUrl(raw: string): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (trimmed.length > 2048) return false;
  if (
    !trimmed.includes('..') &&
    (trimmed.startsWith('/assets/') ||
      trimmed.startsWith('/src/assets/') ||
      trimmed.startsWith('/api/uploads/'))
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeDestinationUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  // Allow internal SPA paths like /templates/foo or /#services (reject protocol-relative // and backslashes)
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('\\');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeManagementIcon(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^[A-Za-z][A-Za-z0-9]{1,31}$/.test(trimmed)) {
    return true;
  }
  return isSafeUrl(trimmed);
}

function parseValidatedImageUrls(
  rawList: unknown,
  fallbackPrimary: string
): { urls: string[]; error?: string } {
  const seen = new Set<string>();
  const urls: string[] = [];

  if (Array.isArray(rawList)) {
    const cleaned = rawList
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
    if (cleaned.length > MAX_TEMPLATE_IMAGES) {
      return { urls: [], error: `Maximum ${MAX_TEMPLATE_IMAGES} images are allowed per template.` };
    }
    for (const u of cleaned) {
      if (!isSafeUrl(u)) {
        return {
          urls: [],
          error: 'Every image URL must be a valid http(s) URL or uploaded asset path.',
        };
      }
      if (!seen.has(u)) {
        seen.add(u);
        urls.push(u);
      }
    }
  } else if (rawList !== undefined && rawList !== null) {
    return { urls: [], error: 'image_urls must be an array of image URLs.' };
  }

  const trimmedFallback = fallbackPrimary.trim();
  if (trimmedFallback) {
    if (!isSafeUrl(trimmedFallback)) {
      return {
        urls: [],
        error: 'Image URL must be a valid http(s) URL or uploaded asset path.',
      };
    }
    if (urls.length === 0) {
      urls.push(trimmedFallback);
    }
  }

  return { urls };
}

function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return true;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

async function getSessionUser(req: Request): Promise<AuthUser | null> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length < 16) return null;
  const tokenHash = hashSessionToken(token);
  return getSessionUserByHash(tokenHash);
}

async function createSession(userId: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  await createSessionRecord(tokenHash, userId, Date.now() + SESSION_TTL_MS);
  return token;
}

async function createSubAdminSession(subAdminId: string, authVersion: number): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  await createSubAdminSessionRecord(tokenHash, subAdminId, authVersion, Date.now() + SESSION_TTL_MS);
  return token;
}

// Lightweight in-memory sliding-window rate limiter for login attempts
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 20;
const loginFailures = new Map<string, number[]>();

function getLoginRateKey(req: Request, identifier: string): string {
  const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  return `${ip}:${identifier.slice(0, 80)}`;
}

function isLoginRateLimited(key: string): boolean {
  const now = Date.now();
  const attempts = (loginFailures.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (attempts.length === 0) {
    loginFailures.delete(key);
    return false;
  }
  loginFailures.set(key, attempts);
  return attempts.length >= LOGIN_MAX_FAILURES;
}

function recordLoginFailure(key: string): void {
  const now = Date.now();
  if (loginFailures.size > 2000) {
    for (const [k, list] of loginFailures.entries()) {
      const fresh = list.filter((ts) => now - ts < LOGIN_WINDOW_MS);
      if (fresh.length === 0) loginFailures.delete(k);
      else loginFailures.set(k, fresh);
    }
  }
  const attempts = (loginFailures.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  attempts.push(now);
  loginFailures.set(key, attempts);
}

function clearLoginFailures(key: string): void {
  loginFailures.delete(key);
}

function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  // Server-to-server webhook routes authenticate via per-system API keys, not browser cookies
  if (req.path.startsWith('/integrations/')) {
    next();
    return;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'XMLHttpRequest') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
  }
  res.status(403).json({ error: 'Invalid request origin.' });
}

const requireAuth = asyncHandler(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.user = user;
  next();
});

const requireCustomerOrAdmin = asyncHandler(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role === 'sub_admin') {
    res.status(403).json({ error: 'Sub-admin accounts cannot access customer-only routes.' });
    return;
  }
  req.user = user;
  next();
});

const requireAdminStaff = asyncHandler(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role !== 'admin' && user.role !== 'sub_admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  if (user.role === 'sub_admin' && user.is_active === false) {
    res.status(403).json({ error: 'This sub-admin account has been deactivated.' });
    return;
  }
  req.user = user;
  next();
});

const requireMainAdmin = asyncHandler(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role === 'sub_admin') {
    res.status(403).json({ error: 'Main Admin permission is required for this action.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  req.user = user;
  next();
});

const SUB_ADMIN_USER_ID_REGEX = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const COUPON_CODE_REGEX = /^[A-Z0-9_-]{3,24}$/;

function calculateCouponDiscount(
  originalAmount: number,
  discountPercent: number
): { discountAmount: number; finalAmount: number } {
  const safeOriginal = Math.max(0, Math.round(originalAmount));
  const safePercent = Math.max(0, Math.min(100, Math.round(discountPercent)));
  const discountAmount = Math.min(safeOriginal, Math.round((safeOriginal * safePercent) / 100));
  const finalAmount = Math.max(0, safeOriginal - discountAmount);
  return { discountAmount, finalAmount };
}

// Lightweight sliding-window rate limiter for public coupon lookups
const COUPON_WINDOW_MS = 5 * 60 * 1000;
const COUPON_MAX_ATTEMPTS = 40;
const couponLookupAttempts = new Map<string, number[]>();

function isCouponLookupRateLimited(req: Request): boolean {
  const key = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const now = Date.now();
  if (couponLookupAttempts.size > 2000) {
    for (const [k, list] of couponLookupAttempts.entries()) {
      const fresh = list.filter((ts) => now - ts < COUPON_WINDOW_MS);
      if (fresh.length === 0) couponLookupAttempts.delete(k);
      else couponLookupAttempts.set(k, fresh);
    }
  }
  const attempts = (couponLookupAttempts.get(key) || []).filter(
    (ts) => now - ts < COUPON_WINDOW_MS
  );
  if (attempts.length >= COUPON_MAX_ATTEMPTS) {
    couponLookupAttempts.set(key, attempts);
    return true;
  }
  attempts.push(now);
  couponLookupAttempts.set(key, attempts);
  return false;
}

function clipLogText(value: unknown, max = 320): string {
  const text = String(value ?? '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function buildTemplateLogSnapshot(row: Record<string, unknown>): Record<string, unknown> {
  const imageUrls = parseStringArray(row.image_urls);
  const images =
    imageUrls.length > 0
      ? imageUrls
      : row.image_url
        ? [String(row.image_url)]
        : [];
  const techStack = parseStringArray(row.tech_stack);
  const featuresEn = parseStringArray(row.features_en);
  const featuresBn = parseStringArray(row.features_bn);
  return {
    slug: String(row.slug || ''),
    category: String(row.category || ''),
    name_en: String(row.name_en || ''),
    name_bn: String(row.name_bn || ''),
    tagline_en: clipLogText(row.tagline_en, 240),
    tagline_bn: clipLogText(row.tagline_bn, 240),
    description_en: clipLogText(row.description_en, 360),
    description_bn: clipLogText(row.description_bn, 360),
    price_setup: Number(row.price_setup || 0),
    price_code: Number(row.price_code || 0),
    live_demo_url: String(row.live_demo_url || ''),
    github_repo: String(row.github_repo || ''),
    github_ref: String(row.github_ref || 'main'),
    image_count: images.length,
    image_urls: images,
    tech_stack: techStack,
    features_en: featuresEn,
    features_bn: featuresBn,
  };
}

function diffSnapshots(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): {
  previousData: Record<string, unknown>;
  updatedData: Record<string, unknown>;
  changedFields: string[];
} {
  const previousData: Record<string, unknown> = {};
  const updatedData: Record<string, unknown> = {};
  const changedFields: string[] = [];
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  for (const key of keys) {
    const prevVal = before[key];
    const nextVal = after[key];
    if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
      previousData[key] = prevVal ?? null;
      updatedData[key] = nextVal ?? null;
      changedFields.push(key);
    }
  }
  return { previousData, updatedData, changedFields };
}

async function logStaffActivity(
  actor: AuthUser,
  payload: {
    action: ActivityAction;
    entityType: ActivityEntityType;
    entityId?: string | number;
    entityLabel?: string;
    summary?: string;
    previousData?: Record<string, unknown> | null;
    updatedData?: Record<string, unknown> | null;
  }
): Promise<void> {
  if (actor.role !== 'admin' && actor.role !== 'sub_admin') return;
  try {
    await appendActivityLog({
      actorRole: actor.role,
      actorId: actor.role === 'sub_admin' ? String(actor.sub_admin_id || '') : `admin_${actor.id}`,
      actorName: actor.name,
      actorUserId: actor.role === 'sub_admin' ? String(actor.user_id || actor.email) : actor.email,
      ...payload,
    });
  } catch (err) {
    console.error(
      '[WebKino ActivityLog] Failed to record log entry:',
      err instanceof Error ? err.message : err
    );
  }
}

await initStore();

const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));

  // Basic security headers (avoid X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Cross-origin support for separate frontend deployments (e.g. Netlify + Render/Railway)
  const allowedOrigins = new Set(
    [
      'https://webkino.site',
      'https://www.webkino.site',
      'https://webkino.netlify.app',
      process.env.APP_URL || '',
      process.env.NETLIFY_URL || '',
      ...(process.env.ALLOWED_ORIGINS || '').split(','),
    ]
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  const netlifyPreviewOriginPattern = /^https:\/\/[a-z0-9-]+--webkino\.netlify\.app$/i;

  function isAllowedOrigin(origin: string): boolean {
    if (!origin) return false;
    return allowedOrigins.has(origin) || netlifyPreviewOriginPattern.test(origin);
  }

  function applyCorsHeaders(req: Request, res: Response): boolean {
    const origin = (req.headers.origin || '').trim().replace(/\/+$/, '');
    if (origin && isAllowedOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Requested-With,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return true;
    }
    return false;
  }

  app.use((req, res, next) => {
    if (req.path === '/' || req.path === '/health' || req.path.startsWith('/api')) {
      if (applyCorsHeaders(req, res)) return;
    }
    next();
  });

  app.use('/api', verifyCsrf);

  // Health check routes for Render / uptime monitoring
  app.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: 'ok', ok: true });
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true });
  });

  const distPath = path.join(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distPath, 'index.html'));
  const isBackendOnly =
    process.env.BACKEND_ONLY === 'true' ||
    (process.env.NODE_ENV === 'production' && !hasDistBuild);

  function isRenderBackendRequest(req: Request): boolean {
    const hostHeader = (
      (req.headers['x-forwarded-host'] as string | undefined) ||
      req.headers.host ||
      ''
    )
      .split(',')[0]
      .trim()
      .toLowerCase()
      .split(':')[0];
    return (
      isBackendOnly ||
      process.env.RENDER === 'true' ||
      hostHeader.endsWith('.onrender.com')
    );
  }

  // Return JSON status at GET / on Render / backend-only deploys while serving the SPA locally & in preview
  app.get('/', (req, res, next) => {
    if (isRenderBackendRequest(req)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ status: 'success', message: 'WebKino Backend is Running' });
      return;
    }
    next();
  });

  // Public platform config (payment instructions & WhatsApp support contact)
  app.get(
    '/api/config',
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');

      const [sigVal, nameVal, heroVal, waVal, bkashVal, nagadVal] = await Promise.all([
        getMeta('owner_signature_url'),
        getMeta('owner_name'),
        getMeta('hero_image_url'),
        getMeta('support_whatsapp'),
        getMeta('bkash_number'),
        getMeta('nagad_number'),
      ]);

      const rawWaSource =
        (waVal && waVal.trim()) || process.env.SUPPORT_WHATSAPP || '8801700000000';
      const rawDigits = rawWaSource.replace(/\D/g, '');
      const whatsapp = /^01\d{9}$/.test(rawDigits) ? `88${rawDigits}` : rawDigits;
      const bkashNumber = (bkashVal && bkashVal.trim()) || '01700-000001';
      const nagadNumber = (nagadVal && nagadVal.trim()) || '01700-000002';

      res.json({
        supportWhatsapp: whatsapp || '8801700000000',
        ownerSignatureUrl:
          (sigVal && sigVal.trim()) ||
          process.env.OWNER_SIGNATURE_URL ||
          DEFAULT_OWNER_SIGNATURE_URL,
        ownerName: nameVal || process.env.OWNER_NAME || 'Jakariya Islam',
        heroImageUrl:
          (heroVal && heroVal.trim()) ||
          '/assets/aistudio/WebKino-poster_26b20b9e.png',
        payments: {
          bkash: {
            label: 'bKash (Personal)',
            number: bkashNumber,
            instructions_en:
              'Send Money to this bKash Personal number, then enter the number you sent money from and your Transaction ID (TrxID).',
            instructions_bn:
              'এই বিকাশ পার্সোনাল নম্বরে সেন্ড মানি করে যে নম্বর দিয়ে টাকা পাঠিয়েছেন সেটি ও ট্রানজেকশন আইডি (TrxID) নিচে লিখুন।',
          },
          nagad: {
            label: 'Nagad (Personal)',
            number: nagadNumber,
            instructions_en:
              'Send Money via Nagad app to this Personal number, then enter the number you sent money from and your TrxID for fast approval.',
            instructions_bn:
              'নগদ পার্সোনাল নম্বরে সেন্ড মানি করে যে নম্বর দিয়ে টাকা পাঠিয়েছেন সেটি ও সঠিক ট্রানজেকশন আইডি জমা দিন।',
          },
        },
      });
    })
  );

  // --- Auth Routes ---
  app.get(
    '/api/auth/me',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const user = await getSessionUser(req);
      res.json({ user });
    })
  );

  app.post('/api/auth/register', (_req, res) => {
    res.status(403).json({
      error: 'Please create your account using Firebase Sign Up (Email/Password or Google).',
    });
  });

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const rawIdentifier =
        typeof req.body?.userId === 'string'
          ? req.body.userId
          : typeof req.body?.email === 'string'
            ? req.body.email
            : '';
      const identifier = rawIdentifier.trim().toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!identifier || !password) {
        res.status(400).json({ error: 'Email or User ID and password are required.' });
        return;
      }

      const rateKey = getLoginRateKey(req, identifier);
      if (isLoginRateLimited(rateKey)) {
        res.status(429).json({
          error: 'Too many failed login attempts. Please wait a few minutes and try again.',
        });
        return;
      }

      // 1. Existing users table (dedicated Main Admin login preserved intact)
      const row = await getUserByEmail(identifier);
      if (row) {
        if (!verifyPassword(password, row.password_hash)) {
          recordLoginFailure(rateKey);
          res.status(401).json({ error: 'Invalid email, User ID, or password.' });
          return;
        }
        clearLoginFailures(rateKey);
        const token = await createSession(row.id);
        setSessionCookie(res, token);

        res.json({
          user: {
            id: row.id,
            name: row.name,
            email: row.email,
            role: row.role,
          },
        });
        return;
      }

      // 2. Sub-Admin login via unique User ID -> mapped Firebase Authentication account
      if (!identifier.includes('@')) {
        const subAdmin = await getSubAdminByUserId(identifier);
        if (subAdmin) {
          try {
            const verified = await verifyFirebaseSubAdminPassword(subAdmin.firebase_email, password);
            if (
              !verified ||
              verified.uid !== subAdmin.firebase_uid ||
              verified.email !== subAdmin.firebase_email
            ) {
              recordLoginFailure(rateKey);
              res.status(401).json({ error: 'Invalid email, User ID, or password.' });
              return;
            }
          } catch (err) {
            if (err instanceof FirebaseSubAdminError) {
              if (err.code === 'USER_DISABLED') {
                res.status(403).json({
                  error: 'This sub-admin account has been deactivated. Please contact the Main Admin.',
                });
                return;
              }
              res.status(err.status).json({ error: err.message });
              return;
            }
            recordLoginFailure(rateKey);
            res.status(401).json({ error: 'Invalid email, User ID, or password.' });
            return;
          }

          if (!subAdmin.is_active) {
            res.status(403).json({
              error: 'This sub-admin account has been deactivated. Please contact the Main Admin.',
            });
            return;
          }

          clearLoginFailures(rateKey);
          const nowIso = new Date().toISOString();
          await updateSubAdmin(subAdmin.id, { lastLoginAt: nowIso }).catch(() => {});

          const token = await createSubAdminSession(subAdmin.id, subAdmin.auth_version);
          setSessionCookie(res, token);

          const sessionUser: AuthUser = {
            id: 0,
            sub_admin_id: subAdmin.id,
            user_id: subAdmin.user_id,
            name: subAdmin.name,
            email: subAdmin.user_id,
            role: 'sub_admin',
            is_active: true,
            created_at: subAdmin.created_at,
          };

          void logStaffActivity(sessionUser, {
            action: 'sub_admin_login',
            entityType: 'auth',
            entityId: subAdmin.id,
            entityLabel: `${subAdmin.name} (${subAdmin.user_id})`,
            summary: `Signed in using User ID ${subAdmin.user_id}`,
            previousData: null,
            updatedData: { auth_provider: 'firebase' },
          });

          res.json({ user: sessionUser, provider: 'firebase' });
          return;
        }
      }

      recordLoginFailure(rateKey);
      res.status(401).json({ error: 'Invalid email, User ID, or password.' });
    })
  );

  app.post(
    '/api/auth/logout',
    asyncHandler(async (req, res) => {
      const token = req.cookies?.[SESSION_COOKIE];
      if (typeof token === 'string' && token.length >= 16) {
        await deleteSessionRecord(hashSessionToken(token));
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    })
  );

  // Exchange verified Firebase ID token (Google or Email/Password) for HttpOnly session cookie
  // Customers always receive customer role; reserved sub-admin Firebase accounts match sub_admins by UID.
  app.post(
    '/api/auth/firebase',
    asyncHandler(async (req, res) => {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
      const requestedDisplayName =
        typeof req.body?.displayName === 'string'
          ? req.body.displayName.replace(/\s+/g, ' ').trim().slice(0, 80)
          : '';
      if (!idToken) {
        res.status(400).json({ error: 'Firebase ID token is required.' });
        return;
      }

      try {
        const claims = await verifyFirebaseIdToken(idToken);

        // Guard reserved internal sub-admin email domain against self-registration or customer fallback
        if (isReservedSubAdminEmail(claims.email)) {
          const matchedSubAdmin = await getSubAdminByFirebaseUid(claims.uid);
          if (
            !matchedSubAdmin ||
            matchedSubAdmin.firebase_email !== claims.email ||
            claims.provider !== 'password'
          ) {
            res.status(403).json({ error: 'This email domain is reserved for staff accounts.' });
            return;
          }
          if (!matchedSubAdmin.is_active) {
            res.status(403).json({
              error: 'This sub-admin account has been deactivated. Please contact the Main Admin.',
            });
            return;
          }
          const token = await createSubAdminSession(matchedSubAdmin.id, matchedSubAdmin.auth_version);
          setSessionCookie(res, token);
          res.json({
            user: {
              id: 0,
              sub_admin_id: matchedSubAdmin.id,
              user_id: matchedSubAdmin.user_id,
              name: matchedSubAdmin.name,
              email: matchedSubAdmin.user_id,
              role: 'sub_admin',
              is_active: true,
              created_at: matchedSubAdmin.created_at,
            },
            provider: claims.provider,
          });
          return;
        }

        const existing = await getUserByEmail(claims.email);
        const resolvedName = claims.hasNameClaim
          ? claims.name
          : requestedDisplayName || claims.name;

        let user: AuthUser;
        if (!existing) {
          const randomPlaceholderPw = crypto.randomBytes(24).toString('hex');
          try {
            user = await createUser(
              resolvedName,
              claims.email,
              hashPassword(randomPlaceholderPw),
              'customer'
            );
          } catch (createErr) {
            if (createErr instanceof StoreError && createErr.code === 'DUPLICATE') {
              const retry = await getUserByEmail(claims.email);
              if (!retry) throw createErr;
              if (retry.role === 'admin') {
                res
                  .status(403)
                  .json({ error: 'Admin account must sign in with the dedicated Admin ID and password.' });
                return;
              }
              user = {
                id: retry.id,
                name: retry.name,
                email: retry.email,
                role: 'customer',
                created_at: retry.created_at,
              };
            } else {
              throw createErr;
            }
          }
        } else if (existing.role === 'admin') {
          res
            .status(403)
            .json({ error: 'Admin account must sign in with the dedicated Admin ID and password.' });
          return;
        } else {
          user = {
            id: existing.id,
            name: existing.name,
            email: existing.email,
            role: 'customer',
            created_at: existing.created_at,
          };
        }

        const token = await createSession(user.id);
        setSessionCookie(res, token);

        res.json({
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: 'customer',
          },
          provider: claims.provider,
        });
      } catch (err) {
        if (err instanceof StoreError) throw err;
        res.status(401).json({
          error: err instanceof Error ? err.message : 'Could not verify Firebase sign-in.',
        });
      }
    })
  );

  // --- Template Routes (Public read) ---
  app.get(
    '/api/templates',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const items = await listPublicTemplates(category, q);
      res.json({ templates: items });
    })
  );

  app.get(
    '/api/templates/:slug',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const slug = String(req.params.slug || '').trim().toLowerCase();
      const item = await getPublicTemplateBySlug(slug);
      if (!item) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      res.json({ template: item });
    })
  );

  // --- Safe Image Upload (stored permanently in Supabase Storage when configured) ---
  app.post(
    '/api/uploads',
    requireAuth,
    asyncHandler(async (req, res) => {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are allowed.' });
        return;
      }

      const mime = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        res.status(400).json({ error: 'Image must be smaller than 2 MB.' });
        return;
      }

      // Magic byte validation
      const isPng =
        mime === 'image/png' &&
        buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const isJpeg =
        mime === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const isWebp =
        mime === 'image/webp' &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP';

      if (!isPng && !isJpeg && !isWebp) {
        res.status(400).json({ error: 'Uploaded file content does not match image format.' });
        return;
      }

      const ext = isPng ? 'png' : isJpeg ? 'jpg' : 'webp';
      const filename = `img_${crypto.randomUUID()}.${ext}`;
      const url = await saveUploadedImage(filename, buffer, mime);
      res.status(201).json({ url });
    })
  );

  app.get('/api/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(resolved);
      return;
    }
    const remoteUrl = getRemoteUploadUrl(filename);
    if (remoteUrl) {
      res.redirect(302, remoteUrl);
      return;
    }
    res.status(404).end();
  });

  // --- Customer Orders ---
  app.get(
    '/api/orders',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rows = await listOrdersByUser(req.user!.id);
      res.json({ orders: rows });
    })
  );

  app.post(
    '/api/orders',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      const templateSlug =
        typeof req.body?.templateSlug === 'string' ? req.body.templateSlug.trim() : '';
      const packageType: PackageType = 'setup';
      const paymentMethod = req.body?.paymentMethod as PaymentMethod;
      const customerName =
        typeof req.body?.customerName === 'string'
          ? req.body.customerName
              .replace(/[\[\]\r\n]+/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 80)
          : '';
      const senderNumber =
        typeof req.body?.senderNumber === 'string' ? req.body.senderNumber.trim() : '';
      const trxId = typeof req.body?.trxId === 'string' ? req.body.trxId.trim() : '';
      const whatsappNumber =
        typeof req.body?.whatsappNumber === 'string' ? req.body.whatsappNumber.trim() : '';
      const customerNotes =
        typeof req.body?.customerNotes === 'string'
          ? req.body.customerNotes.trim().slice(0, 500)
          : '';

      if (!PAYMENT_METHODS.has(paymentMethod)) {
        res.status(400).json({ error: 'Invalid payment method. Choose bKash or Nagad.' });
        return;
      }
      if (customerName.length < 2) {
        res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
        return;
      }
      if (senderNumber.length < 6 || senderNumber.length > 40) {
        res.status(400).json({ error: 'Please enter the phone number you sent money from.' });
        return;
      }
      if (trxId.length < 4 || trxId.length > 60) {
        res.status(400).json({ error: 'Please provide a valid Transaction ID (TrxID).' });
        return;
      }
      if (whatsappNumber.length < 7 || whatsappNumber.length > 30) {
        res.status(400).json({ error: 'Please provide a valid WhatsApp contact number.' });
        return;
      }

      const template = await getPublicTemplateBySlug(templateSlug);
      if (!template) {
        res.status(404).json({ error: 'Selected template was not found.' });
        return;
      }

      // Server-derived authoritative pricing: single all-inclusive Source Code + Setup price, minus verified coupon if provided
      const originalAmount = template.price_setup;
      let amount = originalAmount;
      let discountAmount = 0;
      let discountPercent = 0;
      let appliedCouponCode = '';

      const rawCouponCode =
        typeof req.body?.couponCode === 'string' ? req.body.couponCode.trim().toUpperCase() : '';
      if (rawCouponCode) {
        if (!COUPON_CODE_REGEX.test(rawCouponCode)) {
          res.status(400).json({ error: 'Invalid coupon code format.' });
          return;
        }
        const coupon = await getCouponByCode(rawCouponCode);
        if (!coupon || !coupon.is_active) {
          res.status(400).json({ error: 'This coupon code is invalid or inactive.' });
          return;
        }
        const computed = calculateCouponDiscount(originalAmount, coupon.discount_percent);
        appliedCouponCode = coupon.code;
        discountPercent = coupon.discount_percent;
        discountAmount = computed.discountAmount;
        amount = computed.finalAmount;
      }

      const randomCode = crypto.randomInt(1050, 9999);
      const suffix = crypto.randomBytes(1).toString('hex').toUpperCase();
      const orderCode = `WK-${randomCode}${suffix}`;

      const created = await createOrder({
        orderCode,
        userId: req.user!.id,
        templateId: template.id,
        packageType,
        amount,
        originalAmount,
        discountAmount,
        discountPercent,
        couponCode: appliedCouponCode,
        paymentMethod,
        customerName,
        senderNumber,
        trxId,
        whatsappNumber,
        customerNotes,
      });

      if (appliedCouponCode) {
        await incrementCouponUsage(appliedCouponCode).catch(() => {});
      }

      res.status(201).json({ order: created });
    })
  );

  // --- Coupon Preview / Validation (Public for checkout page, rate-limited) ---
  app.post(
    '/api/coupons/validate',
    asyncHandler(async (req, res) => {
      if (isCouponLookupRateLimited(req)) {
        res.status(429).json({ error: 'Too many coupon checks. Please wait a moment and try again.' });
        return;
      }
      const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const templateSlug =
        typeof req.body?.templateSlug === 'string' ? req.body.templateSlug.trim().toLowerCase() : '';

      if (!rawCode || !COUPON_CODE_REGEX.test(rawCode)) {
        res.status(400).json({ error: 'Please enter a valid coupon code.' });
        return;
      }

      const template = await getPublicTemplateBySlug(templateSlug);
      if (!template) {
        res.status(404).json({ error: 'Selected template was not found.' });
        return;
      }

      const coupon = await getCouponByCode(rawCode);
      if (!coupon || !coupon.is_active) {
        res.status(404).json({ error: 'This coupon code is invalid or inactive.' });
        return;
      }

      const originalAmount = template.price_setup;
      const { discountAmount, finalAmount } = calculateCouponDiscount(
        originalAmount,
        coupon.discount_percent
      );

      res.json({
        valid: true,
        code: coupon.code,
        discountPercent: coupon.discount_percent,
        originalAmount,
        discountAmount,
        finalAmount,
      });
    })
  );

  // Setup Onboarding submission (for Code + Setup orders owned by user)
  app.post(
    '/api/orders/:orderId/setup',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      const orderId = Number(req.params.orderId);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }

      const order = await getOrderForSetup(orderId);
      if (
        !order ||
        (order.user_id !== req.user!.id && req.user!.role !== 'admin') ||
        (Number(order.is_deleted) === 1 && req.user!.role !== 'admin')
      ) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.package_type !== 'setup') {
        res.status(400).json({ error: 'Setup onboarding is only available for Code + Setup orders.' });
        return;
      }

      const storeName = typeof req.body?.storeName === 'string' ? req.body.storeName.trim() : '';
      const logoUrl = typeof req.body?.logoUrl === 'string' ? req.body.logoUrl.trim() : '';
      const domainInfo = typeof req.body?.domainInfo === 'string' ? req.body.domainInfo.trim() : '';
      const contactInfo =
        typeof req.body?.contactInfo === 'string' ? req.body.contactInfo.trim() : '';

      if (storeName.length < 2 || storeName.length > 100) {
        res.status(400).json({ error: 'Store name is required (2–100 characters).' });
        return;
      }
      if (logoUrl && !isSafeUrl(logoUrl)) {
        res.status(400).json({ error: 'Logo URL must be a valid http(s) URL or uploaded image.' });
        return;
      }
      if (contactInfo.length < 5 || contactInfo.length > 240) {
        res.status(400).json({ error: 'Contact details are required.' });
        return;
      }

      const updated = await updateOrderSetup(orderId, {
        storeName,
        logoUrl,
        domainInfo: domainInfo.slice(0, 400),
        contactInfo,
      });

      res.json({ order: updated });
    })
  );

  // --- Protected Source Code Download (.zip) ---
  app.get(
    '/api/download/:orderId',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      const orderId = Number(req.params.orderId);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }

      const order = await getOrderForDownload(orderId);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (Number(order.user_id) !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'You do not have permission to download this order.' });
        return;
      }
      if (Number(order.is_deleted) === 1 && req.user!.role !== 'admin') {
        res.status(404).json({ error: 'This template has been removed and is no longer available.' });
        return;
      }

      const status = String(order.status) as OrderStatus;
      if (!APPROVED_STATUSES.has(status)) {
        res.status(403).json({ error: 'Payment must be verified before downloading source code.' });
        return;
      }

      let licenseKey =
        typeof order.license_key === 'string' && order.license_key ? order.license_key : '';
      const slug = String(order.slug);
      const githubRepo = typeof order.github_repo === 'string' ? order.github_repo.trim() : '';
      const githubRef =
        typeof order.github_ref === 'string' && order.github_ref.trim()
          ? order.github_ref.trim()
          : 'main';

      // Fetch archive BEFORE consuming one of the customer's downloads so failures do not waste quota
      let zipBuffer: Buffer;
      if (githubRepo) {
        try {
          const result = await fetchGitHubRepoZip(githubRepo, githubRef);
          zipBuffer = result.buffer;
        } catch (err) {
          const code = err instanceof Error ? err.message : 'GITHUB_ERROR';
          console.error(`[WebKino] GitHub ZIP fetch failed for template "${slug}": ${code}`);
          if (code === 'GITHUB_ZIP_TOO_LARGE') {
            res.status(502).json({
              error: 'Source archive is too large to stream right now. Please contact support.',
            });
            return;
          }
          res.status(502).json({
            error:
              'Source code package is temporarily unavailable. Please try again or contact support.',
          });
          return;
        }
      } else {
        const provisionalKey = licenseKey || generateLicenseKey(slug);
        licenseKey = provisionalKey;
        zipBuffer = await generateTemplateZip({
          orderCode: String(order.order_code),
          licenseKey: provisionalKey,
          buyerName: String(order.buyer_name),
          buyerEmail: String(order.buyer_email),
          packageType: order.package_type === 'setup' ? 'setup' : 'code',
          template: {
            slug,
            name_en: String(order.name_en),
            name_bn: String(order.name_bn),
            category: String(order.category),
            tagline_en: String(order.tagline_en),
            tech_stack: parseStringArray(order.tech_stack),
            features_en: parseStringArray(order.features_en),
            accent_color: String(order.accent_color || '#1D4ED8'),
          },
        });
      }

      const consumed = await consumeOrderDownload(
        orderId,
        () => generateLicenseKey(slug),
        licenseKey
      );
      if (!consumed) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const safeFileSlug = slug.replace(/[^a-z0-9-]/gi, '').toLowerCase();
      const safeOrderCode = String(order.order_code).replace(/[^A-Z0-9-]/gi, '');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="webkino-${safeFileSlug}-${safeOrderCode}.zip"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    })
  );

  // --- Support Tickets (Customer) ---
  app.get(
    '/api/tickets',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const enriched = await listTicketsByUser(req.user!.id);
      res.json({ tickets: enriched });
    })
  );

  app.post(
    '/api/tickets',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const orderIdRaw = req.body?.orderId ? Number(req.body.orderId) : null;

      if (subject.length < 4 || subject.length > 140) {
        res.status(400).json({ error: 'Subject must be between 4 and 140 characters.' });
        return;
      }
      if (message.length < 6 || message.length > 2000) {
        res.status(400).json({ error: 'Message must be between 6 and 2000 characters.' });
        return;
      }

      const ticket = await createTicket({
        userId: req.user!.id,
        senderName: req.user!.name,
        orderIdRaw,
        subject,
        message,
      });

      res.status(201).json({ ticket });
    })
  );

  app.post(
    '/api/tickets/:ticketId/reply',
    requireCustomerOrAdmin,
    asyncHandler(async (req, res) => {
      const ticketId = Number(req.params.ticketId);
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

      if (!Number.isInteger(ticketId) || ticketId <= 0) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      if (message.length < 2 || message.length > 2000) {
        res.status(400).json({ error: 'Reply cannot be empty.' });
        return;
      }

      const ticket = await getTicketOwner(ticketId);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }
      if (ticket.user_id !== req.user!.id && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Forbidden.' });
        return;
      }

      const updated = await replyToTicket({
        ticketId,
        senderRole: req.user!.role === 'admin' ? 'admin' : 'customer',
        senderName: req.user!.name,
        body: message,
      });

      res.json({ ticket: updated });
    })
  );

  // --- Admin & Sub-Admin Routes (Server-enforced RBAC) ---
  app.get(
    '/api/admin/overview',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const isMainAdmin = req.user!.role === 'admin';
      const [overview, sigVal, nameVal, heroVal, waVal, bkashVal, nagadVal] = await Promise.all([
        getAdminOverview(),
        isMainAdmin ? getMeta('owner_signature_url') : Promise.resolve(null),
        isMainAdmin ? getMeta('owner_name') : Promise.resolve(null),
        isMainAdmin ? getMeta('hero_image_url') : Promise.resolve(null),
        isMainAdmin ? getMeta('support_whatsapp') : Promise.resolve(null),
        isMainAdmin ? getMeta('bkash_number') : Promise.resolve(null),
        isMainAdmin ? getMeta('nagad_number') : Promise.resolve(null),
      ]);

      res.json({
        orders: overview.orders,
        templates: overview.templates,
        deletedNotices: isMainAdmin ? overview.deletedNotices : [],
        tickets: [],
        githubConfigured: isGitHubTokenConfigured(),
        ownerSignatureUrl: isMainAdmin ? sigVal ?? process.env.OWNER_SIGNATURE_URL ?? '' : '',
        ownerName: isMainAdmin ? nameVal || process.env.OWNER_NAME || 'Jakariya Islam' : '',
        heroImageUrl: isMainAdmin ? heroVal ?? '' : '',
        supportWhatsapp: isMainAdmin
          ? (waVal && waVal.trim()) || process.env.SUPPORT_WHATSAPP || '8801700000000'
          : '',
        bkashNumber: isMainAdmin ? (bkashVal && bkashVal.trim()) || '01700-000001' : '',
        nagadNumber: isMainAdmin ? (nagadVal && nagadVal.trim()) || '01700-000002' : '',
        storageMode: getStorageMode(),
      });
    })
  );

  app.patch(
    '/api/admin/settings',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const {
        ownerName,
        ownerSignatureUrl,
        heroImageUrl,
        supportWhatsapp,
        bkashNumber,
        nagadNumber,
      } = req.body || {};
      const entries: Record<string, string> = {};
      const phonePattern = /^[0-9+\-\s]{6,24}$/;

      if (typeof ownerName === 'string') {
        entries.owner_name = ownerName.trim().slice(0, 100);
      }
      if (typeof ownerSignatureUrl === 'string') {
        const trimmed = ownerSignatureUrl.trim();
        if (trimmed && !isSafeUrl(trimmed)) {
          res.status(400).json({ error: 'Signature URL must be a valid http(s) URL or uploaded image.' });
          return;
        }
        entries.owner_signature_url = trimmed;
      }
      if (typeof heroImageUrl === 'string') {
        const trimmed = heroImageUrl.trim();
        if (trimmed && !isSafeUrl(trimmed)) {
          res.status(400).json({ error: 'Hero image URL must be a valid http(s) URL or uploaded image.' });
          return;
        }
        entries.hero_image_url = trimmed;
      }
      if (typeof supportWhatsapp === 'string') {
        const trimmed = supportWhatsapp.trim();
        if (trimmed) {
          if (!phonePattern.test(trimmed)) {
            res.status(400).json({ error: 'Please enter a valid WhatsApp number (digits only, e.g. 017XXXXXXXX or 88017XXXXXXXX).' });
            return;
          }
          const digits = trimmed.replace(/\D/g, '');
          if (digits.length < 8 || digits.length > 16) {
            res.status(400).json({ error: 'WhatsApp number must contain 8–16 digits.' });
            return;
          }
          entries.support_whatsapp = /^01\d{9}$/.test(digits) ? `88${digits}` : digits;
        } else {
          entries.support_whatsapp = '';
        }
      }
      if (typeof bkashNumber === 'string') {
        const trimmed = bkashNumber.trim();
        if (trimmed) {
          const digits = trimmed.replace(/\D/g, '');
          if (!phonePattern.test(trimmed) || digits.length < 8 || digits.length > 16) {
            res.status(400).json({ error: 'Please enter a valid bKash number (e.g. 01700-000001).' });
            return;
          }
        }
        entries.bkash_number = trimmed;
      }
      if (typeof nagadNumber === 'string') {
        const trimmed = nagadNumber.trim();
        if (trimmed) {
          const digits = trimmed.replace(/\D/g, '');
          if (!phonePattern.test(trimmed) || digits.length < 8 || digits.length > 16) {
            res.status(400).json({ error: 'Please enter a valid Nagad number (e.g. 01700-000002).' });
            return;
          }
        }
        entries.nagad_number = trimmed;
      }

      if (Object.keys(entries).length > 0) {
        const [prevName, prevSig, prevHero, prevWa, prevBkash, prevNagad] = await Promise.all([
          getMeta('owner_name'),
          getMeta('owner_signature_url'),
          getMeta('hero_image_url'),
          getMeta('support_whatsapp'),
          getMeta('bkash_number'),
          getMeta('nagad_number'),
        ]);
        const before: Record<string, unknown> = {};
        const after: Record<string, unknown> = {};
        if ('owner_name' in entries) {
          before.owner_name = prevName || process.env.OWNER_NAME || 'Jakariya Islam';
          after.owner_name = entries.owner_name;
        }
        if ('owner_signature_url' in entries) {
          before.owner_signature = prevSig ? 'Custom signature' : 'Default signature';
          after.owner_signature = entries.owner_signature_url ? 'Custom signature' : 'Default signature';
        }
        if ('hero_image_url' in entries) {
          before.hero_image = prevHero ? 'Custom hero image' : 'Default hero image';
          after.hero_image = entries.hero_image_url ? 'Custom hero image' : 'Default hero image';
        }
        if ('support_whatsapp' in entries) {
          before.support_whatsapp = prevWa || process.env.SUPPORT_WHATSAPP || '8801700000000';
          after.support_whatsapp = entries.support_whatsapp || process.env.SUPPORT_WHATSAPP || '8801700000000';
        }
        if ('bkash_number' in entries) {
          before.bkash_number = prevBkash || '01700-000001';
          after.bkash_number = entries.bkash_number || '01700-000001';
        }
        if ('nagad_number' in entries) {
          before.nagad_number = prevNagad || '01700-000002';
          after.nagad_number = entries.nagad_number || '01700-000002';
        }
        await setMetaEntries(entries);
        const { previousData, updatedData, changedFields } = diffSnapshots(before, after);
        if (changedFields.length > 0) {
          await logStaffActivity(req.user!, {
            action: 'settings_updated',
            entityType: 'settings',
            entityId: 'platform_settings',
            entityLabel: 'Platform & Payment Settings',
            summary: `Updated ${changedFields.join(', ')}`,
            previousData,
            updatedData,
          });
        }
      }
      res.json({ success: true });
    })
  );

  app.patch(
    '/api/admin/orders/:orderId',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const orderId = Number(req.params.orderId);
      const nextStatus = req.body?.status as OrderStatus;
      const adminNotes =
        typeof req.body?.adminNotes === 'string'
          ? req.body.adminNotes.trim().slice(0, 600)
          : undefined;
      const resetDownloads = req.user!.role === 'admin' && Boolean(req.body?.resetDownloads);

      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      if (!ALL_ORDER_STATUSES.has(nextStatus)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }

      const existing = await getOrderForAdminUpdate(orderId);
      if (!existing) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const licenseKey =
        APPROVED_STATUSES.has(nextStatus) && !existing.license_key
          ? generateLicenseKey(existing.slug)
          : existing.license_key;

      const updated = await updateOrderAdmin(orderId, {
        status: nextStatus,
        licenseKey,
        adminNotes,
        resetDownloads,
      });

      const prevSnap: Record<string, unknown> = {
        status: existing.status,
        admin_notes: existing.admin_notes,
        license_key: existing.license_key || null,
      };
      const nextSnap: Record<string, unknown> = {
        status: nextStatus,
        admin_notes: adminNotes !== undefined ? adminNotes : existing.admin_notes,
        license_key: licenseKey || null,
      };
      const { previousData, updatedData, changedFields } = diffSnapshots(prevSnap, nextSnap);
      if (changedFields.length > 0 || resetDownloads) {
        const isApproval =
          !APPROVED_STATUSES.has(existing.status) && APPROVED_STATUSES.has(nextStatus);
        const isRejection = existing.status !== 'rejected' && nextStatus === 'rejected';
        const action: ActivityAction = isApproval
          ? 'order_approved'
          : isRejection
            ? 'order_rejected'
            : 'order_status_updated';
        await logStaffActivity(req.user!, {
          action,
          entityType: 'order',
          entityId: orderId,
          entityLabel: `${existing.order_code} · ${existing.template_name_en}`,
          summary: isApproval
            ? `Approved order ${existing.order_code} (${existing.status} → ${nextStatus})`
            : isRejection
              ? `Rejected order ${existing.order_code} (${existing.status} → rejected)`
              : `Updated order ${existing.order_code} (${existing.status} → ${nextStatus})`,
          previousData: Object.keys(previousData).length > 0 ? previousData : { status: existing.status },
          updatedData: Object.keys(updatedData).length > 0 ? updatedData : { status: nextStatus },
        });
      }

      res.json({ order: updated });
    })
  );

  app.delete(
    '/api/admin/orders/:orderId',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const orderId = Number(req.params.orderId);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }

      const existing = await getOrderForAdminUpdate(orderId);
      if (!existing) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const deleted = await deleteOrderById(orderId);
      if (!deleted) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'order_deleted',
        entityType: 'order',
        entityId: orderId,
        entityLabel: `${existing.order_code} · ${existing.template_name_en}`,
        summary: `Deleted order ${existing.order_code} (${existing.status})`,
        previousData: {
          order_code: existing.order_code,
          status: existing.status,
          customer_name: existing.customer_name,
        },
        updatedData: null,
      });

      res.json({ ok: true });
    })
  );

  app.post(
    '/api/admin/templates',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const slug = String(req.body?.slug || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const rawCategory = String(req.body?.category || 'fashion').trim() as TemplateCategory;
      const category: TemplateCategory = CATEGORIES.has(rawCategory) ? rawCategory : 'fashion';
      const nameEn = String(req.body?.name_en || '').trim() || String(req.body?.name_bn || '').trim();
      const nameBn = String(req.body?.name_bn || '').trim() || nameEn;
      const taglineBn =
        String(req.body?.tagline_bn || '').trim() || String(req.body?.tagline_en || '').trim();
      const taglineEn = String(req.body?.tagline_en || '').trim() || taglineBn;
      const descriptionBn =
        String(req.body?.description_bn || '').trim() ||
        String(req.body?.description_en || '').trim() ||
        taglineBn;
      const descriptionEn = String(req.body?.description_en || '').trim() || descriptionBn;
      const priceSetup = Number(req.body?.price_setup);
      const priceCode = Number(req.body?.price_code || priceSetup);
      const techStack = Array.isArray(req.body?.tech_stack)
        ? req.body.tech_stack.map((s: unknown) => String(s).trim()).filter(Boolean)
        : ['React', 'Tailwind CSS'];
      const parsedFeaturesEn = Array.isArray(req.body?.features_en)
        ? req.body.features_en.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const parsedFeaturesBn = Array.isArray(req.body?.features_bn)
        ? req.body.features_bn.map((s: unknown) => String(s).trim()).filter(Boolean)
        : [];
      const featuresBn = parsedFeaturesBn.length > 0 ? parsedFeaturesBn : parsedFeaturesEn;
      const featuresEn = parsedFeaturesEn.length > 0 ? parsedFeaturesEn : featuresBn;
      const rawImageUrl = String(req.body?.image_url || '').trim();
      const parsedImages = parseValidatedImageUrls(req.body?.image_urls, rawImageUrl);
      const imageUrls =
        parsedImages.urls.length > 0 ? parsedImages.urls : [DEFAULT_TEMPLATE_IMAGE];
      const imageUrl = imageUrls[0];
      const accentColor = String(req.body?.accent_color || '#1D4ED8').trim();
      const liveDemoUrl = String(req.body?.live_demo_url || '').trim();
      const githubRepo = normalizeGitHubRepo(String(req.body?.github_repo || ''));
      const githubRef = String(req.body?.github_ref || 'main').trim() || 'main';

      if (!slug || slug.length < 3) {
        res
          .status(400)
          .json({ error: 'Valid English slug is required (min 3 letters/numbers, e.g. urban-wear).' });
        return;
      }
      if (!nameEn || !taglineBn) {
        res.status(400).json({ error: 'Name and tagline are required.' });
        return;
      }
      if (
        !Number.isFinite(priceCode) ||
        priceCode <= 0 ||
        !Number.isFinite(priceSetup) ||
        priceSetup <= 0
      ) {
        res.status(400).json({ error: 'Valid positive prices are required.' });
        return;
      }
      if (parsedImages.error) {
        res.status(400).json({ error: parsedImages.error });
        return;
      }
      if (!isSafeHttpUrl(liveDemoUrl)) {
        res.status(400).json({ error: 'Live Demo URL must start with https:// or http://' });
        return;
      }
      if (!isValidGitHubRepo(githubRepo)) {
        res
          .status(400)
          .json({ error: 'GitHub Repo must look like owner/repo (or a github.com URL).' });
        return;
      }
      if (!isValidGitHubRef(githubRef)) {
        res.status(400).json({ error: 'GitHub branch or tag name contains invalid characters.' });
        return;
      }

      if (await templateSlugExists(slug)) {
        res.status(409).json({ error: 'A template with this slug already exists.' });
        return;
      }

      try {
        const created = await createTemplate({
          slug,
          category,
          name_en: nameEn,
          name_bn: nameBn,
          tagline_en: taglineEn,
          tagline_bn: taglineBn,
          description_en: descriptionEn,
          description_bn: descriptionBn,
          price_code: Math.round(priceCode),
          price_setup: Math.round(priceSetup),
          tech_stack: techStack,
          features_en: featuresEn,
          features_bn: featuresBn,
          image_url: imageUrl,
          image_urls: imageUrls,
          accent_color: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : '#1D4ED8',
          live_demo_url: liveDemoUrl,
          github_repo: githubRepo,
          github_ref: githubRef,
        });
        await logStaffActivity(req.user!, {
          action: 'template_created',
          entityType: 'template',
          entityId: created.id,
          entityLabel: `${created.name_en} (/${created.slug})`,
          summary: `Added new template "${created.name_en}"`,
          previousData: null,
          updatedData: buildTemplateLogSnapshot(created as unknown as Record<string, unknown>),
        });
        res.status(201).json({ template: created });
      } catch (err) {
        if (err instanceof StoreError && err.code === 'DUPLICATE') {
          res.status(409).json({ error: 'A template with this slug already exists.' });
          return;
        }
        throw err;
      }
    })
  );

  app.put(
    '/api/admin/templates/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }

      const existing = await getRawTemplateById(id);
      if (!existing) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }

      const rawCategory = String(req.body?.category ?? existing.category ?? 'fashion') as TemplateCategory;
      const category: TemplateCategory = CATEGORIES.has(rawCategory) ? rawCategory : 'fashion';

      const priceSetup = Number(req.body?.price_setup ?? existing.price_setup);
      const priceCode = Number(req.body?.price_code ?? priceSetup);
      if (
        !Number.isFinite(priceCode) ||
        priceCode <= 0 ||
        !Number.isFinite(priceSetup) ||
        priceSetup <= 0
      ) {
        res.status(400).json({ error: 'Prices must be positive numbers.' });
        return;
      }

      const hasExplicitGallery = req.body?.image_urls !== undefined;
      const existingGallery = parseStringArray(existing.image_urls);
      const fallbackImageUrl = String(req.body?.image_url ?? existing.image_url ?? '').trim();
      const parsedImages = hasExplicitGallery
        ? parseValidatedImageUrls(req.body?.image_urls, fallbackImageUrl)
        : parseValidatedImageUrls(
            existingGallery.length > 0
              ? req.body?.image_url !== undefined && fallbackImageUrl
                ? [fallbackImageUrl, ...existingGallery.filter((u) => u !== fallbackImageUrl)].slice(
                    0,
                    MAX_TEMPLATE_IMAGES
                  )
                : existingGallery
              : [fallbackImageUrl || DEFAULT_TEMPLATE_IMAGE],
            fallbackImageUrl
          );
      if (parsedImages.error) {
        res.status(400).json({ error: parsedImages.error });
        return;
      }
      const imageUrls =
        parsedImages.urls.length > 0
          ? parsedImages.urls
          : [String(existing.image_url || DEFAULT_TEMPLATE_IMAGE)];
      const imageUrl = imageUrls[0];

      const liveDemoUrl =
        req.body?.live_demo_url !== undefined
          ? String(req.body.live_demo_url || '').trim()
          : String(existing.live_demo_url || '');
      if (!isSafeHttpUrl(liveDemoUrl)) {
        res.status(400).json({ error: 'Live Demo URL must start with https:// or http://' });
        return;
      }

      const githubRepo =
        req.body?.github_repo !== undefined
          ? normalizeGitHubRepo(String(req.body.github_repo || ''))
          : String(existing.github_repo || '');
      const githubRef =
        req.body?.github_ref !== undefined
          ? String(req.body.github_ref || 'main').trim() || 'main'
          : String(existing.github_ref || 'main');

      if (!isValidGitHubRepo(githubRepo)) {
        res
          .status(400)
          .json({ error: 'GitHub Repo must look like owner/repo (or a github.com URL).' });
        return;
      }
      if (!isValidGitHubRef(githubRef)) {
        res.status(400).json({ error: 'GitHub branch or tag name contains invalid characters.' });
        return;
      }

      const techStack = Array.isArray(req.body?.tech_stack)
        ? req.body.tech_stack.map((s: unknown) => String(s).trim()).filter(Boolean)
        : parseStringArray(existing.tech_stack);
      const parsedFeaturesEn = Array.isArray(req.body?.features_en)
        ? req.body.features_en.map((s: unknown) => String(s).trim()).filter(Boolean)
        : null;
      const parsedFeaturesBn = Array.isArray(req.body?.features_bn)
        ? req.body.features_bn.map((s: unknown) => String(s).trim()).filter(Boolean)
        : null;
      const featuresBn =
        parsedFeaturesBn !== null
          ? parsedFeaturesBn.length > 0
            ? parsedFeaturesBn
            : parsedFeaturesEn ?? []
          : parseStringArray(existing.features_bn);
      const featuresEn =
        parsedFeaturesEn !== null
          ? parsedFeaturesEn.length > 0
            ? parsedFeaturesEn
            : featuresBn
          : parsedFeaturesBn !== null
            ? featuresBn
            : parseStringArray(existing.features_en);

      const nameEn =
        String(req.body?.name_en ?? existing.name_en).trim() || String(existing.name_en).trim();
      const nameBnRaw = String(req.body?.name_bn ?? existing.name_bn).trim();
      const nameBn = nameBnRaw || nameEn;
      const taglineBnInput =
        req.body?.tagline_bn !== undefined ? String(req.body.tagline_bn).trim() : null;
      const taglineEnInput =
        req.body?.tagline_en !== undefined ? String(req.body.tagline_en).trim() : null;
      const taglineBn =
        (taglineBnInput !== null ? taglineBnInput : String(existing.tagline_bn || '').trim()) ||
        taglineEnInput ||
        String(existing.tagline_en || '').trim();
      const taglineEn =
        (taglineEnInput !== null
          ? taglineEnInput
          : taglineBnInput !== null
            ? taglineBn
            : String(existing.tagline_en || '').trim()) || taglineBn;
      const descriptionBnInput =
        req.body?.description_bn !== undefined ? String(req.body.description_bn).trim() : null;
      const descriptionEnInput =
        req.body?.description_en !== undefined ? String(req.body.description_en).trim() : null;
      const descriptionBn =
        (descriptionBnInput !== null
          ? descriptionBnInput
          : String(existing.description_bn || '').trim()) ||
        descriptionEnInput ||
        String(existing.description_en || '').trim();
      const descriptionEn =
        (descriptionEnInput !== null
          ? descriptionEnInput
          : descriptionBnInput !== null
            ? descriptionBn
            : String(existing.description_en || '').trim()) || descriptionBn;

      const updated = await updateTemplate(id, {
        category,
        name_en: nameEn,
        name_bn: nameBn,
        tagline_en: taglineEn,
        tagline_bn: taglineBn,
        description_en: descriptionEn,
        description_bn: descriptionBn,
        price_code: Math.round(priceCode),
        price_setup: Math.round(priceSetup),
        tech_stack: techStack,
        features_en: featuresEn,
        features_bn: featuresBn,
        image_url: imageUrl,
        image_urls: imageUrls,
        live_demo_url: liveDemoUrl,
        github_repo: githubRepo,
        github_ref: githubRef,
      });

      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      const beforeSnap = buildTemplateLogSnapshot(existing);
      const afterSnap = buildTemplateLogSnapshot(updated as unknown as Record<string, unknown>);
      const { previousData, updatedData, changedFields } = diffSnapshots(beforeSnap, afterSnap);
      if (changedFields.length > 0) {
        await logStaffActivity(req.user!, {
          action: 'template_updated',
          entityType: 'template',
          entityId: updated.id,
          entityLabel: `${updated.name_en} (/${updated.slug})`,
          summary: `Updated ${changedFields.join(', ')} on "${updated.name_en}"`,
          previousData,
          updatedData,
        });
      }
      res.json({ template: updated });
    })
  );

  app.delete(
    '/api/admin/templates/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid template ID.' });
        return;
      }

      const existing = await getRawTemplateById(id);
      if (!existing) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }

      const result = await deleteTemplate(id);
      if (!result) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      await logStaffActivity(req.user!, {
        action: 'template_deleted',
        entityType: 'template',
        entityId: id,
        entityLabel: `${String(existing.name_en || existing.slug)} (/${String(existing.slug || '')})`,
        summary: `Deleted template "${String(existing.name_en || existing.slug)}"`,
        previousData: buildTemplateLogSnapshot(existing),
        updatedData: null,
      });
      res.json({ ok: true, orderCount: result.orderCount });
    })
  );

  app.delete(
    '/api/admin/deleted-notices/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
      }
      await dismissDeletedNotice(id);
      res.json({ ok: true });
    })
  );

  app.patch(
    '/api/admin/tickets/:id/status',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      const status = String(req.body?.status || '') as TicketStatus;
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid ticket ID.' });
        return;
      }
      if (!['open', 'answered', 'closed'].includes(status)) {
        res.status(400).json({ error: 'Invalid ticket status.' });
        return;
      }
      await updateTicketStatus(id, status);
      res.json({ ok: true });
    })
  );

  // --- Sub-Admin Management Routes (List: Main Admin & Sub-Admin read-only; Mutations: Main Admin ONLY) ---
  app.get(
    '/api/admin/sub-admins',
    requireAdminStaff,
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const subAdmins = await listSubAdmins();
      res.json({ subAdmins });
    })
  );

  app.post(
    '/api/admin/sub-admins',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const name =
        typeof req.body?.name === 'string' ? req.body.name.replace(/\s+/g, ' ').trim() : '';
      const userId =
        typeof req.body?.userId === 'string' ? req.body.userId.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }
      if (!SUB_ADMIN_USER_ID_REGEX.test(userId)) {
        res.status(400).json({
          error:
            'User ID must be 3–32 characters using letters, numbers, dots, underscores, or hyphens (no spaces or @).',
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Password and Confirm Password do not match.' });
        return;
      }

      const [existingUser, existingSubAdmin] = await Promise.all([
        getUserByEmail(userId),
        getSubAdminByUserId(userId),
      ]);
      if (existingUser || existingSubAdmin) {
        res.status(409).json({ error: 'This User ID is already taken. Please choose another.' });
        return;
      }

      let firebaseUser: { uid: string; email: string };
      try {
        const mappedEmail = buildMappedSubAdminEmail();
        firebaseUser = await createFirebaseSubAdminUser(mappedEmail, password, name);
      } catch (err) {
        if (err instanceof FirebaseSubAdminError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        throw err;
      }

      try {
        const created = await createSubAdmin({
          name,
          userId,
          firebaseUid: firebaseUser.uid,
          firebaseEmail: firebaseUser.email,
          createdById: req.user!.id,
          createdByName: req.user!.name,
        });

        await logStaffActivity(req.user!, {
          action: 'sub_admin_created',
          entityType: 'sub_admin',
          entityId: created.id,
          entityLabel: `${created.name} (${created.user_id})`,
          summary: `Created sub-admin account "${created.name}" (${created.user_id})`,
          previousData: null,
          updatedData: {
            name: created.name,
            user_id: created.user_id,
            is_active: true,
          },
        });

        res.status(201).json({ subAdmin: toPublicSubAdmin(created) });
      } catch (err) {
        if (err instanceof StoreError && err.code === 'DUPLICATE') {
          res.status(409).json({ error: 'This User ID is already taken. Please choose another.' });
          return;
        }
        throw err;
      }
    })
  );

  app.patch(
    '/api/admin/sub-admins/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getSubAdminById(id);
      if (!existing) {
        res.status(404).json({ error: 'Sub-admin not found.' });
        return;
      }

      const name =
        req.body?.name !== undefined
          ? String(req.body.name || '').replace(/\s+/g, ' ').trim()
          : existing.name;
      const userId =
        req.body?.userId !== undefined
          ? String(req.body.userId || '').trim().toLowerCase()
          : existing.user_id;

      if (name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
        return;
      }
      if (!SUB_ADMIN_USER_ID_REGEX.test(userId)) {
        res.status(400).json({
          error:
            'User ID must be 3–32 characters using letters, numbers, dots, underscores, or hyphens (no spaces or @).',
        });
        return;
      }

      if (userId !== existing.user_id) {
        const [existingUser, existingSubAdmin] = await Promise.all([
          getUserByEmail(userId),
          getSubAdminByUserId(userId),
        ]);
        if (existingUser || (existingSubAdmin && existingSubAdmin.id !== id)) {
          res.status(409).json({ error: 'This User ID is already taken. Please choose another.' });
          return;
        }
      }

      try {
        const updated = await updateSubAdmin(id, { name, userId });
        if (!updated) {
          res.status(404).json({ error: 'Sub-admin not found.' });
          return;
        }
        const { previousData, updatedData, changedFields } = diffSnapshots(
          { name: existing.name, user_id: existing.user_id },
          { name: updated.name, user_id: updated.user_id }
        );
        if (changedFields.length > 0) {
          await logStaffActivity(req.user!, {
            action: 'sub_admin_updated',
            entityType: 'sub_admin',
            entityId: updated.id,
            entityLabel: `${updated.name} (${updated.user_id})`,
            summary: `Updated ${changedFields.join(', ')} for sub-admin ${updated.user_id}`,
            previousData,
            updatedData,
          });
        }
        res.json({ subAdmin: toPublicSubAdmin(updated) });
      } catch (err) {
        if (err instanceof StoreError && err.code === 'DUPLICATE') {
          res.status(409).json({ error: 'This User ID is already taken. Please choose another.' });
          return;
        }
        throw err;
      }
    })
  );

  app.post(
    '/api/admin/sub-admins/:id/password',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Password and Confirm Password do not match.' });
        return;
      }

      const existing = await getSubAdminById(id);
      if (!existing) {
        res.status(404).json({ error: 'Sub-admin not found.' });
        return;
      }

      let nextFirebase: { uid: string; email: string | null };
      try {
        nextFirebase = await updateFirebaseSubAdminPassword(
          existing.firebase_uid,
          password,
          existing.name
        );
      } catch (err) {
        if (err instanceof FirebaseSubAdminError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        throw err;
      }

      const updated = await updateSubAdmin(id, {
        firebaseUid: nextFirebase.uid,
        firebaseEmail: nextFirebase.email ?? existing.firebase_email,
        bumpAuthVersion: true,
      });
      await deleteSessionsForSubAdmin(id);

      await logStaffActivity(req.user!, {
        action: 'sub_admin_password_changed',
        entityType: 'sub_admin',
        entityId: id,
        entityLabel: `${existing.name} (${existing.user_id})`,
        summary: `Changed password and revoked active sessions for ${existing.user_id}`,
        previousData: { password: '••••••••' },
        updatedData: { password: 'Updated (sessions revoked)' },
      });

      res.json({ ok: true, subAdmin: updated ? toPublicSubAdmin(updated) : toPublicSubAdmin(existing) });
    })
  );

  app.patch(
    '/api/admin/sub-admins/:id/status',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      if (typeof req.body?.isActive !== 'boolean') {
        res.status(400).json({ error: 'isActive boolean is required.' });
        return;
      }
      const isActive = req.body.isActive;
      const existing = await getSubAdminById(id);
      if (!existing) {
        res.status(404).json({ error: 'Sub-admin not found.' });
        return;
      }

      const updated = await updateSubAdmin(id, {
        isActive,
        bumpAuthVersion: !isActive,
      });
      if (!updated) {
        res.status(404).json({ error: 'Sub-admin not found.' });
        return;
      }

      if (!isActive) {
        await deleteSessionsForSubAdmin(id);
      }
      await setFirebaseSubAdminDisabled(updated.firebase_uid, !isActive);

      if (existing.is_active !== isActive) {
        await logStaffActivity(req.user!, {
          action: 'sub_admin_status_changed',
          entityType: 'sub_admin',
          entityId: id,
          entityLabel: `${updated.name} (${updated.user_id})`,
          summary: isActive
            ? `Activated sub-admin ${updated.user_id}`
            : `Deactivated sub-admin ${updated.user_id}`,
          previousData: { status: existing.is_active ? 'active' : 'deactivated' },
          updatedData: { status: isActive ? 'active' : 'deactivated' },
        });
      }

      res.json({ subAdmin: toPublicSubAdmin(updated) });
    })
  );

  app.delete(
    '/api/admin/sub-admins/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getSubAdminById(id);
      if (!existing) {
        res.status(404).json({ error: 'Sub-admin not found.' });
        return;
      }

      await deleteSessionsForSubAdmin(id);
      const deleted = await deleteSubAdmin(id);
      if (!deleted) {
        res.status(404).json({ error: 'Sub-admin not found.' });
        return;
      }

      await deleteFirebaseSubAdminUser(existing.firebase_uid);

      await logStaffActivity(req.user!, {
        action: 'sub_admin_deleted',
        entityType: 'sub_admin',
        entityId: id,
        entityLabel: `${existing.name} (${existing.user_id})`,
        summary: `Deleted sub-admin ${existing.user_id}`,
        previousData: {
          name: existing.name,
          user_id: existing.user_id,
          status: existing.is_active ? 'active' : 'deactivated',
        },
        updatedData: null,
      });

      res.json({ ok: true });
    })
  );

  // --- Activity Logs (Main Admin ONLY, view & permanent delete) ---
  app.get(
    '/api/admin/activity-logs',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const subAdminId =
        typeof req.query.subAdminId === 'string' ? req.query.subAdminId.trim() : '';
      const rawRole = typeof req.query.actorRole === 'string' ? req.query.actorRole.trim() : 'all';
      const actorRole: 'all' | 'sub_admin' | 'admin' =
        rawRole === 'sub_admin' || rawRole === 'admin' ? rawRole : 'all';
      const action = typeof req.query.action === 'string' ? req.query.action.trim() : 'all';
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const limit = Number(req.query.limit || 100);
      const offset = Number(req.query.offset || 0);

      const result = await listActivityLogs({
        subAdminId,
        actorRole,
        action,
        q,
        limit: Number.isFinite(limit) ? limit : 100,
        offset: Number.isFinite(offset) ? offset : 0,
      });
      res.json(result);
    })
  );

  app.delete(
    '/api/admin/activity-logs',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const subAdminId =
        typeof req.query.subAdminId === 'string'
          ? req.query.subAdminId.trim()
          : typeof req.body?.subAdminId === 'string'
            ? req.body.subAdminId.trim()
            : '';
      const rawOlder =
        req.query.olderThanDays !== undefined
          ? req.query.olderThanDays
          : req.body?.olderThanDays;

      let olderThanDays: number | undefined;
      if (rawOlder !== undefined && rawOlder !== null && String(rawOlder).trim() !== '') {
        const parsed = Number(rawOlder);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 3650) {
          res.status(400).json({ error: 'olderThanDays must be an integer between 1 and 3650.' });
          return;
        }
        olderThanDays = parsed;
      }

      const result = await deleteActivityLogs({
        subAdminId: subAdminId || undefined,
        olderThanDays,
      });
      res.json({ ok: true, deletedCount: result.deletedCount });
    })
  );

  app.delete(
    '/api/admin/activity-logs/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const id = String(req.params.id || '').trim();
      if (!id) {
        res.status(400).json({ error: 'Activity log ID is required.' });
        return;
      }
      const deleted = await deleteActivityLogById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Activity log not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  app.all('/api/admin/activity-logs*', requireMainAdmin, (_req, res) => {
    res.status(405).json({ error: 'Only viewing and deleting activity logs are allowed.' });
  });

  // --- Coupon Management Routes (Main Admin & Sub-Admin BOTH allowed) ---
  app.get(
    '/api/admin/coupons',
    requireAdminStaff,
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const coupons = await listCoupons();
      res.json({ coupons });
    })
  );

  app.post(
    '/api/admin/coupons',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const rawDiscount = Number(req.body?.discountPercent);
      const isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true;

      if (!COUPON_CODE_REGEX.test(code)) {
        res.status(400).json({
          error:
            'Coupon code must be 3–24 characters using letters, numbers, hyphens, or underscores (no spaces).',
        });
        return;
      }
      if (!Number.isFinite(rawDiscount) || !Number.isInteger(rawDiscount) || rawDiscount < 1 || rawDiscount > 100) {
        res.status(400).json({ error: 'Discount percentage must be a whole number between 1 and 100.' });
        return;
      }

      const existing = await getCouponByCode(code);
      if (existing) {
        res.status(409).json({ error: 'A coupon with this code already exists.' });
        return;
      }

      try {
        const created = await createCoupon({
          code,
          discountPercent: rawDiscount,
          isActive,
          createdByRole: req.user!.role === 'sub_admin' ? 'sub_admin' : 'admin',
          createdById:
            req.user!.role === 'sub_admin'
              ? String(req.user!.sub_admin_id || '')
              : `admin_${req.user!.id}`,
          createdByName: req.user!.name,
        });

        await logStaffActivity(req.user!, {
          action: 'coupon_created',
          entityType: 'coupon',
          entityId: created.id,
          entityLabel: `${created.code} (${created.discount_percent}%)`,
          summary: `Created coupon ${created.code} with ${created.discount_percent}% discount`,
          previousData: null,
          updatedData: {
            code: created.code,
            discount_percent: created.discount_percent,
            is_active: created.is_active,
          },
        });

        res.status(201).json({ coupon: created });
      } catch (err) {
        if (err instanceof StoreError && err.code === 'DUPLICATE') {
          res.status(409).json({ error: 'A coupon with this code already exists.' });
          return;
        }
        throw err;
      }
    })
  );

  app.patch(
    '/api/admin/coupons/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getCouponById(id);
      if (!existing) {
        res.status(404).json({ error: 'Coupon not found.' });
        return;
      }

      const patch: { code?: string; discountPercent?: number; isActive?: boolean } = {};
      if (req.body?.code !== undefined) {
        const nextCode = String(req.body.code || '').trim().toUpperCase();
        if (!COUPON_CODE_REGEX.test(nextCode)) {
          res.status(400).json({
            error:
              'Coupon code must be 3–24 characters using letters, numbers, hyphens, or underscores (no spaces).',
          });
          return;
        }
        if (nextCode !== existing.code) {
          const dup = await getCouponByCode(nextCode);
          if (dup && dup.id !== id) {
            res.status(409).json({ error: 'A coupon with this code already exists.' });
            return;
          }
        }
        patch.code = nextCode;
      }

      if (req.body?.discountPercent !== undefined) {
        const nextDiscount = Number(req.body.discountPercent);
        if (
          !Number.isFinite(nextDiscount) ||
          !Number.isInteger(nextDiscount) ||
          nextDiscount < 1 ||
          nextDiscount > 100
        ) {
          res
            .status(400)
            .json({ error: 'Discount percentage must be a whole number between 1 and 100.' });
          return;
        }
        patch.discountPercent = nextDiscount;
      }

      if (req.body?.isActive !== undefined) {
        if (typeof req.body.isActive !== 'boolean') {
          res.status(400).json({ error: 'isActive must be a boolean.' });
          return;
        }
        patch.isActive = req.body.isActive;
      }

      try {
        const updated = await updateCoupon(id, patch);
        if (!updated) {
          res.status(404).json({ error: 'Coupon not found.' });
          return;
        }

        const { previousData, updatedData, changedFields } = diffSnapshots(
          {
            code: existing.code,
            discount_percent: existing.discount_percent,
            is_active: existing.is_active,
          },
          {
            code: updated.code,
            discount_percent: updated.discount_percent,
            is_active: updated.is_active,
          }
        );

        if (changedFields.length > 0) {
          await logStaffActivity(req.user!, {
            action: 'coupon_updated',
            entityType: 'coupon',
            entityId: updated.id,
            entityLabel: `${updated.code} (${updated.discount_percent}%)`,
            summary: `Updated ${changedFields.join(', ')} on coupon ${updated.code}`,
            previousData,
            updatedData,
          });
        }

        res.json({ coupon: updated });
      } catch (err) {
        if (err instanceof StoreError && err.code === 'DUPLICATE') {
          res.status(409).json({ error: 'A coupon with this code already exists.' });
          return;
        }
        throw err;
      }
    })
  );

  app.delete(
    '/api/admin/coupons/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getCouponById(id);
      if (!existing) {
        res.status(404).json({ error: 'Coupon not found.' });
        return;
      }
      const deleted = await deleteCoupon(id);
      if (!deleted) {
        res.status(404).json({ error: 'Coupon not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'coupon_deleted',
        entityType: 'coupon',
        entityId: id,
        entityLabel: `${existing.code} (${existing.discount_percent}%)`,
        summary: `Deleted coupon ${existing.code} (${existing.discount_percent}% off)`,
        previousData: {
          code: existing.code,
          discount_percent: existing.discount_percent,
          is_active: existing.is_active,
        },
        updatedData: null,
      });

      res.json({ ok: true });
    })
  );

  // --- Service Ratings (Public read; any logged-in customer can rate with zero purchase required) ---
  function buildRatingsSummary(items: Array<{ rating: number }>) {
    const distribution = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let sum = 0;
    for (const item of items) {
      const clamped = Math.max(1, Math.min(5, Math.round(Number(item.rating || 1))));
      sum += clamped;
      distribution[String(clamped) as '1' | '2' | '3' | '4' | '5'] += 1;
    }
    const total = items.length;
    const average = total > 0 ? Math.round((sum / total) * 10) / 10 : 0;
    return { average, total, distribution };
  }

  const ratingSubmitAttempts = new Map<string, number[]>();
  function isRatingSubmitRateLimited(req: Request, userId: number): boolean {
    const key = `${userId}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const windowMs = 60_000;
    const maxAttempts = 12;
    const recent = (ratingSubmitAttempts.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxAttempts) {
      ratingSubmitAttempts.set(key, recent);
      return true;
    }
    recent.push(now);
    ratingSubmitAttempts.set(key, recent);
    if (ratingSubmitAttempts.size > 500) {
      for (const [k, list] of ratingSubmitAttempts.entries()) {
        const fresh = list.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) ratingSubmitAttempts.delete(k);
        else ratingSubmitAttempts.set(k, fresh);
      }
    }
    return false;
  }

  app.get(
    '/api/ratings',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const [sessionUser, all] = await Promise.all([
        getSessionUser(req),
        listServiceRatings(),
      ]);
      const currentUserId =
        sessionUser && sessionUser.role !== 'sub_admin' ? sessionUser.id : null;

      const publicRatings = all.map((r) => ({
        id: r.id,
        user_name: r.user_name,
        rating: r.rating,
        comment: r.comment,
        created_at: r.created_at,
        updated_at: r.updated_at,
        is_mine: currentUserId !== null && r.user_id === currentUserId,
      }));
      const myRating = currentUserId !== null
        ? publicRatings.find((r) => r.is_mine) || null
        : null;

      res.json({
        summary: buildRatingsSummary(all),
        ratings: publicRatings,
        myRating,
      });
    })
  );

  app.post(
    '/api/ratings',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      if (user.role === 'sub_admin') {
        res.status(403).json({ error: 'Sub-admin staff accounts cannot submit public ratings.' });
        return;
      }
      if (isRatingSubmitRateLimited(req, user.id)) {
        res.status(429).json({ error: 'Too many rating updates. Please wait a moment and try again.' });
        return;
      }

      const rawUserName =
        typeof req.body?.userName === 'string'
          ? req.body.userName
              .replace(/[\r\n]+/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 60)
          : '';
      if (rawUserName.length < 2) {
        res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
        return;
      }

      const rawRating = Number(req.body?.rating);
      if (!Number.isFinite(rawRating) || !Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
        res.status(400).json({ error: 'Please select a rating between 1 and 5 stars.' });
        return;
      }

      const rawComment = typeof req.body?.comment === 'string' ? req.body.comment : '';
      if (!rawComment.trim() || rawComment.length < 10) {
        res.status(400).json({ error: 'Review comment must be at least 10 characters (including spaces).' });
        return;
      }
      if (rawComment.length > 500) {
        res.status(400).json({ error: 'Review comment must be 500 characters or less (including spaces).' });
        return;
      }

      const { record, isUpdate } = await upsertServiceRating({
        userId: user.id,
        userName: rawUserName,
        userEmail: user.email || '',
        rating: rawRating,
        comment: rawComment,
      });

      const all = await listServiceRatings();
      const publicRatings = all.map((r) => ({
        id: r.id,
        user_name: r.user_name,
        rating: r.rating,
        comment: r.comment,
        created_at: r.created_at,
        updated_at: r.updated_at,
        is_mine: r.user_id === user.id,
      }));
      const myRating = {
        id: record.id,
        user_name: record.user_name,
        rating: record.rating,
        comment: record.comment,
        created_at: record.created_at,
        updated_at: record.updated_at,
        is_mine: true,
      };

      res.status(isUpdate ? 200 : 201).json({
        updated: isUpdate,
        summary: buildRatingsSummary(all),
        ratings: publicRatings,
        myRating,
      });
    })
  );

  app.delete(
    '/api/ratings/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      if (user.role === 'sub_admin') {
        res.status(403).json({ error: 'Sub-admin staff accounts cannot manage customer ratings here.' });
        return;
      }
      await deleteServiceRatingByUserId(user.id);
      const all = await listServiceRatings();
      const publicRatings = all.map((r) => ({
        id: r.id,
        user_name: r.user_name,
        rating: r.rating,
        comment: r.comment,
        created_at: r.created_at,
        updated_at: r.updated_at,
        is_mine: false,
      }));
      res.json({
        ok: true,
        summary: buildRatingsSummary(all),
        ratings: publicRatings,
        myRating: null,
      });
    })
  );

  // --- Admin & Sub-Admin Ratings Management (Both can view and delete ratings) ---
  app.get(
    '/api/admin/ratings',
    requireAdminStaff,
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const ratings = await listServiceRatings();
      res.json({
        summary: buildRatingsSummary(ratings),
        ratings,
      });
    })
  );

  app.delete(
    '/api/admin/ratings/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getServiceRatingById(id);
      if (!existing) {
        res.status(404).json({ error: 'Rating not found.' });
        return;
      }
      const deleted = await deleteServiceRatingById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Rating not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'rating_deleted',
        entityType: 'rating',
        entityId: id,
        entityLabel: `${existing.user_name} (${existing.rating}★)`,
        summary: `Deleted ${existing.rating}-star rating by ${existing.user_name}`,
        previousData: {
          user_name: existing.user_name,
          rating: existing.rating,
          comment: existing.comment,
        },
        updatedData: null,
      });

      res.json({ ok: true });
    })
  );

  // --- Public Management Systems (Read-only, strictly active systems) ---
  app.get(
    '/api/management-systems',
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const systems = await listManagementSystems({ activeOnly: true });
      res.json({ systems });
    })
  );

  // --- Admin Management Systems CRUD (Staff can list/add/edit/reorder/delete; API keys & webhooks strictly Main Admin only) ---
  app.get(
    '/api/admin/management-systems',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const isMain = req.user?.role === 'admin';
      const systems = await listManagementSystems({ activeOnly: false });
      if (!isMain) {
        res.json({ systems });
        return;
      }
      const integrations = await listSystemIntegrations();
      const integMap = new Map(integrations.map((item) => [item.management_system_id, item]));
      const enriched = systems.map((sys) => ({
        ...sys,
        integration: toPublicIntegration(integMap.get(sys.id)),
      }));
      res.json({ systems: enriched });
    })
  );

  app.post(
    '/api/admin/management-systems',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const iconRaw = typeof req.body?.icon === 'string' ? req.body.icon.trim() : '';
      const icon = iconRaw || 'LayoutGrid';
      const destinationUrl =
        typeof req.body?.destination_url === 'string' ? req.body.destination_url.trim() : '';
      const statusRaw = String(req.body?.status || 'active').toLowerCase();
      const status: ManagementSystemStatus = statusRaw === 'inactive' ? 'inactive' : 'active';
      const rawOrder = req.body?.display_order;
      const displayOrder =
        rawOrder !== undefined && rawOrder !== null && rawOrder !== ''
          ? Number(rawOrder)
          : undefined;

      if (name.length < 2 || name.length > 80) {
        res.status(400).json({ error: 'System name must be between 2 and 80 characters.' });
        return;
      }
      if (description.length > 240) {
        res.status(400).json({ error: 'Description must be 240 characters or less.' });
        return;
      }
      if (!isSafeManagementIcon(icon)) {
        res.status(400).json({ error: 'Invalid icon. Choose a preset icon or upload a valid PNG/JPG/WebP image.' });
        return;
      }
      if (!isSafeDestinationUrl(destinationUrl)) {
        res.status(400).json({
          error: 'Destination URL must be a valid http(s) URL or an internal path starting with /.',
        });
        return;
      }
      if (displayOrder !== undefined && (!Number.isFinite(displayOrder) || displayOrder < 0 || displayOrder > 9999)) {
        res.status(400).json({ error: 'Display order must be a number between 0 and 9999.' });
        return;
      }

      const created = await createManagementSystem({
        name,
        description,
        icon,
        destination_url: destinationUrl,
        status,
        display_order: displayOrder,
      });

      // Automatically provision one permanent API key per management system (non-blocking)
      let initialIntegration = null;
      try {
        const ensured = await ensureSystemIntegrationKey(created.id);
        initialIntegration = toPublicIntegration(ensured.integration);
      } catch (err) {
        console.warn('[WebKino] Could not auto-create integration key for new system:', err);
      }

      await logStaffActivity(req.user!, {
        action: 'management_system_created',
        entityType: 'management_system',
        entityId: created.id,
        entityLabel: created.name,
        summary: `Added management system "${created.name}" (${created.status})`,
        previousData: null,
        updatedData: {
          name: created.name,
          description: created.description,
          destination_url: created.destination_url,
          status: created.status,
          display_order: created.display_order,
        },
      });

      const isMain = req.user?.role === 'admin';
      res.status(201).json({
        system: isMain
          ? {
              ...created,
              integration: initialIntegration,
            }
          : created,
      });
    })
  );

  app.put(
    '/api/admin/management-systems/reorder',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const orderedIds = req.body?.orderedIds;
      if (!Array.isArray(orderedIds) || orderedIds.length > 200) {
        res.status(400).json({ error: 'orderedIds must be an array of system IDs.' });
        return;
      }
      const cleanedIds = orderedIds
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter(Boolean);
      const systems = await reorderManagementSystems(cleanedIds);

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: 'reorder',
        entityLabel: 'Display Order',
        summary: `Reordered ${systems.length} management system(s)`,
        previousData: null,
        updatedData: { ordered_count: systems.length },
      });

      res.json({ systems });
    })
  );

  app.patch(
    '/api/admin/management-systems/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getManagementSystemById(id);
      if (!existing) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }

      const patch: Partial<{
        name: string;
        description: string;
        icon: string;
        destination_url: string;
        status: ManagementSystemStatus;
        display_order: number;
      }> = {};

      if ('name' in (req.body || {})) {
        const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
        if (name.length < 2 || name.length > 80) {
          res.status(400).json({ error: 'System name must be between 2 and 80 characters.' });
          return;
        }
        patch.name = name;
      }
      if ('description' in (req.body || {})) {
        const description =
          typeof req.body.description === 'string' ? req.body.description.trim() : '';
        if (description.length > 240) {
          res.status(400).json({ error: 'Description must be 240 characters or less.' });
          return;
        }
        patch.description = description;
      }
      if ('icon' in (req.body || {})) {
        const iconRaw = typeof req.body.icon === 'string' ? req.body.icon.trim() : '';
        const icon = iconRaw || 'LayoutGrid';
        if (!isSafeManagementIcon(icon)) {
          res.status(400).json({
            error: 'Invalid icon. Choose a preset icon or upload a valid PNG/JPG/WebP image.',
          });
          return;
        }
        patch.icon = icon;
      }
      if ('destination_url' in (req.body || {})) {
        const destinationUrl =
          typeof req.body.destination_url === 'string' ? req.body.destination_url.trim() : '';
        if (!isSafeDestinationUrl(destinationUrl)) {
          res.status(400).json({
            error: 'Destination URL must be a valid http(s) URL or an internal path starting with /.',
          });
          return;
        }
        patch.destination_url = destinationUrl;
      }
      if ('status' in (req.body || {})) {
        const statusRaw = String(req.body.status || '').toLowerCase();
        if (statusRaw !== 'active' && statusRaw !== 'inactive') {
          res.status(400).json({ error: 'Status must be either active or inactive.' });
          return;
        }
        patch.status = statusRaw;
      }
      if ('display_order' in (req.body || {})) {
        const num = Number(req.body.display_order);
        if (!Number.isFinite(num) || num < 0 || num > 9999) {
          res.status(400).json({ error: 'Display order must be a number between 0 and 9999.' });
          return;
        }
        patch.display_order = Math.round(num);
      }

      const updated = await updateManagementSystem(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: updated.id,
        entityLabel: updated.name,
        summary: `Updated management system "${updated.name}"`,
        previousData: {
          name: existing.name,
          description: existing.description,
          destination_url: existing.destination_url,
          status: existing.status,
          display_order: existing.display_order,
        },
        updatedData: {
          name: updated.name,
          description: updated.description,
          destination_url: updated.destination_url,
          status: updated.status,
          display_order: updated.display_order,
        },
      });

      res.json({ system: updated });
    })
  );

  app.delete(
    '/api/admin/management-systems/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getManagementSystemById(id);
      if (!existing) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }
      const deleted = await deleteManagementSystemById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }

      await deleteSystemIntegration(id).catch(() => {});

      await logStaffActivity(req.user!, {
        action: 'management_system_deleted',
        entityType: 'management_system',
        entityId: id,
        entityLabel: existing.name,
        summary: `Deleted management system "${existing.name}"`,
        previousData: {
          name: existing.name,
          description: existing.description,
          destination_url: existing.destination_url,
          status: existing.status,
          display_order: existing.display_order,
        },
        updatedData: null,
      });

      res.json({ ok: true });
    })
  );

  // --- Admin Management System Webhook / API Key Controls (Main Admin only) ---
  // Idempotent reveal: returns the system's single permanent API key (auto-creates once if missing, never rotates an existing key)
  app.post(
    '/api/admin/management-systems/:id/integration/reveal',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const id = String(req.params.id || '').trim();
      const system = await getManagementSystemById(id);
      if (!system) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }
      const { integration, apiKey, callbackSecret, created, isLegacy } =
        await ensureSystemIntegrationKey(id);

      if (created) {
        await logStaffActivity(req.user!, {
          action: 'management_system_updated',
          entityType: 'management_system',
          entityId: id,
          entityLabel: system.name,
          summary: `Created permanent API key for "${system.name}"`,
          previousData: null,
          updatedData: {
            api_key_prefix: integration.api_key_prefix,
            callback_url: integration.callback_url,
          },
        });
      }

      res.json({
        integration: {
          ...toPublicIntegration(integration),
          has_recoverable_key: !isLegacy,
        },
        apiKey,
        callbackSecret,
        created,
        isLegacy,
      });
    })
  );

  app.post(
    '/api/admin/management-systems/:id/integration/rotate-key',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const system = await getManagementSystemById(id);
      if (!system) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }

      const callbackUrlRaw =
        typeof req.body?.callback_url === 'string' ? req.body.callback_url.trim() : undefined;
      if (callbackUrlRaw !== undefined && callbackUrlRaw && !isValidCallbackUrlFormat(callbackUrlRaw)) {
        res.status(400).json({
          error: 'Callback URL must be a valid public http(s) URL (no localhost or private IPs).',
        });
        return;
      }

      const { integration, apiKey, callbackSecret } = await upsertSystemIntegrationKey({
        managementSystemId: id,
        callbackUrl: callbackUrlRaw,
      });

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: id,
        entityLabel: system.name,
        summary: `Generated/rotated integration API key for "${system.name}"`,
        previousData: null,
        updatedData: {
          api_key_prefix: integration.api_key_prefix,
          callback_url: integration.callback_url,
        },
      });

      res.json({
        integration: toPublicIntegration(integration),
        apiKey,
        callbackSecret,
      });
    })
  );

  app.patch(
    '/api/admin/management-systems/:id/integration',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const system = await getManagementSystemById(id);
      if (!system) {
        res.status(404).json({ error: 'Management system not found.' });
        return;
      }
      const existing = await getSystemIntegration(id);
      if (!existing) {
        res.status(404).json({ error: 'Generate an API key first before saving webhook settings.' });
        return;
      }
      const callbackUrl =
        typeof req.body?.callback_url === 'string' ? req.body.callback_url.trim() : '';
      if (callbackUrl && !isValidCallbackUrlFormat(callbackUrl)) {
        res.status(400).json({
          error: 'Callback URL must be a valid public http(s) URL (no localhost or private IPs).',
        });
        return;
      }
      const updated = await updateSystemIntegrationCallbackUrl(id, callbackUrl);
      if (!updated) {
        res.status(404).json({ error: 'Integration not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: id,
        entityLabel: system.name,
        summary: `Updated callback webhook URL for "${system.name}"`,
        previousData: { callback_url: existing.callback_url },
        updatedData: { callback_url: updated.callback_url },
      });

      res.json({ integration: toPublicIntegration(updated) });
    })
  );

  app.delete(
    '/api/admin/management-systems/:id/integration',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const system = await getManagementSystemById(id);
      const deleted = await deleteSystemIntegration(id);
      if (!deleted) {
        res.status(404).json({ error: 'No active API key found for this system.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: id,
        entityLabel: system?.name || id,
        summary: `Revoked integration API key for "${system?.name || id}"`,
        previousData: null,
        updatedData: { integration_revoked: true },
      });

      res.json({ ok: true });
    })
  );

  app.all('/api/admin/management-systems*', requireMainAdmin, (_req, res) => {
    res.status(405).json({ error: 'Method not allowed.' });
  });

  // --- Admin Standalone API Keys (No Management System required; Main Admin only) ---
  app.get(
    '/api/admin/integration-keys',
    requireMainAdmin,
    asyncHandler(async (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const keys = await listStandaloneApiKeys();
      res.json({
        keys: keys.map((item) => toPublicStandaloneApiKey(item)).filter(Boolean),
      });
    })
  );

  // Idempotent reveal for standalone/general key: returns the single permanent key (creates once if missing, never rotates)
  app.post(
    '/api/admin/integration-keys/:id/reveal',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const idRaw = String(req.params.id || 'general').trim();
      const keyId = /^[a-zA-Z0-9_-]{2,48}$/.test(idRaw) ? idRaw : '';
      if (!keyId) {
        res.status(400).json({ error: 'Invalid key ID.' });
        return;
      }
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim()
          ? req.body.label.trim().slice(0, 80)
          : undefined;
      const { record, apiKey, callbackSecret, created, isLegacy } =
        await ensureStandaloneApiKey(keyId, label);

      if (created) {
        await logStaffActivity(req.user!, {
          action: 'management_system_updated',
          entityType: 'management_system',
          entityId: record.id,
          entityLabel: record.label,
          summary: `Created permanent standalone API key "${record.label}"`,
          previousData: null,
          updatedData: {
            api_key_prefix: record.api_key_prefix,
            standalone: true,
          },
        });
      }

      res.json({
        key: {
          ...toPublicStandaloneApiKey(record),
          has_recoverable_key: !isLegacy,
        },
        apiKey,
        callbackSecret,
        created,
        isLegacy,
      });
    })
  );

  app.post(
    '/api/admin/integration-keys/rotate',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const idRaw = typeof req.body?.id === 'string' ? req.body.id.trim() : 'general';
      const keyId = /^[a-zA-Z0-9_-]{2,48}$/.test(idRaw) ? idRaw : 'general';
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim()
          ? req.body.label.trim().slice(0, 80)
          : undefined;
      const callbackUrlRaw =
        typeof req.body?.callback_url === 'string' ? req.body.callback_url.trim() : undefined;
      if (callbackUrlRaw !== undefined && callbackUrlRaw && !isValidCallbackUrlFormat(callbackUrlRaw)) {
        res.status(400).json({
          error: 'Callback URL must be a valid public http(s) URL (no localhost or private IPs).',
        });
        return;
      }

      const { record, apiKey, callbackSecret } = await upsertStandaloneApiKey({
        id: keyId,
        label,
        callbackUrl: callbackUrlRaw,
      });

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: record.id,
        entityLabel: record.label,
        summary: `Generated/rotated standalone API key "${record.label}"`,
        previousData: null,
        updatedData: {
          api_key_prefix: record.api_key_prefix,
          callback_url: record.callback_url,
          standalone: true,
        },
      });

      res.json({
        key: toPublicStandaloneApiKey(record),
        apiKey,
        callbackSecret,
      });
    })
  );

  app.patch(
    '/api/admin/integration-keys/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getStandaloneApiKey(id);
      if (!existing) {
        res.status(404).json({ error: 'Generate an API key first before saving settings.' });
        return;
      }
      const label =
        typeof req.body?.label === 'string' && req.body.label.trim()
          ? req.body.label.trim().slice(0, 80)
          : undefined;
      const callbackUrl =
        typeof req.body?.callback_url === 'string' ? req.body.callback_url.trim() : undefined;
      if (callbackUrl !== undefined && callbackUrl && !isValidCallbackUrlFormat(callbackUrl)) {
        res.status(400).json({
          error: 'Callback URL must be a valid public http(s) URL (no localhost or private IPs).',
        });
        return;
      }

      const updated = await updateStandaloneApiKeyMeta(id, { label, callbackUrl });
      if (!updated) {
        res.status(404).json({ error: 'Standalone API key not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: updated.id,
        entityLabel: updated.label,
        summary: `Updated standalone API key settings for "${updated.label}"`,
        previousData: { label: existing.label, callback_url: existing.callback_url },
        updatedData: { label: updated.label, callback_url: updated.callback_url },
      });

      res.json({ key: toPublicStandaloneApiKey(updated) });
    })
  );

  app.delete(
    '/api/admin/integration-keys/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getStandaloneApiKey(id);
      const deleted = await deleteStandaloneApiKey(id);
      if (!deleted) {
        res.status(404).json({ error: 'No active standalone API key found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'management_system_updated',
        entityType: 'management_system',
        entityId: id,
        entityLabel: existing?.label || id,
        summary: `Revoked standalone API key "${existing?.label || id}"`,
        previousData: null,
        updatedData: { standalone_key_revoked: true },
      });

      res.json({ ok: true });
    })
  );

  app.all('/api/admin/integration-keys*', requireMainAdmin, (_req, res) => {
    res.status(405).json({ error: 'Method not allowed.' });
  });

  // --- Server-to-Server External Management System Webhook Routes (API Key Auth) ---
  function extractIncomingApiKey(req: Request): string {
    const headerCandidates = [
      req.headers['x-api-key'],
      req.headers['x-admin-api-key'],
      req.headers['x-external-api-key'],
      req.headers['x-webhook-secret'],
    ];
    for (const candidate of headerCandidates) {
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      const trimmedAuth = authHeader.trim();
      const lower = trimmedAuth.toLowerCase();
      if (lower.startsWith('bearer ')) return trimmedAuth.slice(7).trim();
      if (lower.startsWith('apikey ')) return trimmedAuth.slice(7).trim();
      if (trimmedAuth.startsWith('wk_ms_')) return trimmedAuth;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const bodyKey = body.api_key ?? body.apiKey;
    if (typeof bodyKey === 'string' && bodyKey.trim()) {
      return bodyKey.trim();
    }
    return '';
  }

  function pickFirstText(
    sources: Array<Record<string, unknown>>,
    keys: string[],
    maxLen: number
  ): string {
    for (const src of sources) {
      for (const k of keys) {
        const val = src[k];
        if (typeof val === 'string' && val.trim()) {
          return val.trim().slice(0, maxLen);
        }
        if (typeof val === 'number' && Number.isFinite(val)) {
          return String(val).slice(0, maxLen);
        }
      }
    }
    return '';
  }

  function pickFirstNumber(sources: Array<Record<string, unknown>>, keys: string[]): number {
    for (const src of sources) {
      for (const k of keys) {
        const val = src[k];
        if (val === undefined || val === null || val === '') continue;
        const num = Number(val);
        if (Number.isFinite(num)) {
          return Math.max(0, Math.round(num * 100) / 100);
        }
      }
    }
    return 0;
  }

  app.post(
    '/api/integrations/orders',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawKey = extractIncomingApiKey(req);
      if (!rawKey) {
        res.status(401).json({ error: 'Missing API key. Pass x-api-key or Authorization: Bearer.' });
        return;
      }
      const auth = await authenticateIntegrationByApiKey(rawKey);
      if (!auth) {
        res.status(401).json({ error: 'Invalid or revoked API key.' });
        return;
      }

      const rawBody =
        req.body && typeof req.body === 'object' && !Array.isArray(req.body)
          ? (req.body as Record<string, unknown>)
          : {};
      const nestedOrder =
        rawBody.order && typeof rawBody.order === 'object' && !Array.isArray(rawBody.order)
          ? (rawBody.order as Record<string, unknown>)
          : null;
      const nestedData =
        rawBody.data && typeof rawBody.data === 'object' && !Array.isArray(rawBody.data)
          ? (rawBody.data as Record<string, unknown>)
          : null;
      const sources = [rawBody, nestedOrder, nestedData].filter(
        (s): s is Record<string, unknown> => Boolean(s)
      );

      const trxId = pickFirstText(
        sources,
        ['trx_id', 'trxId', 'transaction_id', 'transactionId', 'tx_id', 'txId'],
        100
      );
      const externalOrderId =
        pickFirstText(
          sources,
          [
            'external_order_id',
            'externalOrderId',
            'order_id',
            'orderId',
            'order_code',
            'orderCode',
            'invoice_id',
            'invoiceId',
            'payment_id',
            'paymentId',
            'id',
            '_id',
          ],
          120
        ) || trxId;
      const customerEmail = pickFirstText(
        sources,
        ['customer_email', 'customerEmail', 'student_email', 'studentEmail', 'user_email', 'userEmail', 'email'],
        180
      );
      const customerPhone = pickFirstText(
        sources,
        [
          'customer_phone',
          'customerPhone',
          'student_phone',
          'studentPhone',
          'phone',
          'mobile',
          'whatsapp',
          'whatsapp_number',
          'whatsappNumber',
        ],
        60
      );
      const customerName =
        pickFirstText(
          sources,
          [
            'customer_name',
            'customerName',
            'student_name',
            'studentName',
            'full_name',
            'fullName',
            'name',
            'user_name',
            'userName',
            'school_name',
            'schoolName',
            'institute_name',
            'instituteName',
          ],
          120
        ) || customerEmail || customerPhone;
      const planName = pickFirstText(
        sources,
        [
          'plan_name',
          'planName',
          'package_name',
          'packageName',
          'product_name',
          'productName',
          'plan',
          'package',
          'title',
        ],
        160
      );
      const amount = pickFirstNumber(sources, [
        'amount',
        'price',
        'total_amount',
        'totalAmount',
        'total',
        'fee',
      ]);
      const currencyRaw = pickFirstText(sources, ['currency'], 10);
      const currency =
        currencyRaw
          .toUpperCase()
          .replace(/[^A-Z]/g, '')
          .slice(0, 10) || 'BDT';
      const paymentMethod = pickFirstText(
        sources,
        ['payment_method', 'paymentMethod', 'method', 'gateway'],
        40
      );
      const senderNumber = pickFirstText(
        sources,
        ['sender_number', 'senderNumber', 'payment_number', 'paymentNumber', 'from_number', 'fromNumber'],
        60
      );
      const customerNotes = pickFirstText(
        sources,
        ['customer_notes', 'customerNotes', 'notes', 'note', 'message'],
        500
      );

      if (!externalOrderId) {
        res.status(400).json({ error: 'external_order_id (or order_id) is required.' });
        return;
      }
      if (!customerName || customerName.length < 2) {
        res.status(400).json({ error: 'customer_name is required (at least 2 characters).' });
        return;
      }

      let safeMetadata: Record<string, unknown> = {};
      const metaCandidate = rawBody.metadata ?? nestedOrder?.metadata ?? nestedData?.metadata;
      if (metaCandidate && typeof metaCandidate === 'object' && !Array.isArray(metaCandidate)) {
        const serialized = JSON.stringify(metaCandidate);
        if (serialized.length <= 4096) {
          safeMetadata = metaCandidate as Record<string, unknown>;
        }
      }

      const incomingSystemName =
        auth.isStandalone && typeof rawBody.system_name === 'string' && rawBody.system_name.trim()
          ? rawBody.system_name.trim().slice(0, 80)
          : auth.sourceName;

      const { record, duplicate } = await createExternalOrder({
        management_system_id: auth.sourceId,
        management_system_name: incomingSystemName,
        external_order_id: externalOrderId,
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        plan_name: planName,
        amount,
        currency,
        payment_method: paymentMethod,
        sender_number: senderNumber,
        trx_id: trxId,
        customer_notes: customerNotes,
        metadata_json: safeMetadata,
      });

      res.status(duplicate ? 200 : 201).json({
        ok: true,
        duplicate,
        order_id: record.id,
        external_order_id: record.external_order_id,
        management_system_name: record.management_system_name,
        status: record.status,
        approved: record.status === 'approved',
      });
    })
  );

  app.get(
    '/api/integrations/orders/:externalOrderId',
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawKey = extractIncomingApiKey(req);
      if (!rawKey) {
        res.status(401).json({ error: 'Missing API key.' });
        return;
      }
      const auth = await authenticateIntegrationByApiKey(rawKey);
      if (!auth) {
        res.status(401).json({ error: 'Invalid or revoked API key.' });
        return;
      }
      const externalOrderId = String(req.params.externalOrderId || '').trim();
      const order = await getExternalOrderBySystemAndExternalId(auth.sourceId, externalOrderId);
      if (!order) {
        res.status(404).json({ error: 'Order not found for this management system.' });
        return;
      }
      res.json({
        ok: true,
        order_id: order.id,
        external_order_id: order.external_order_id,
        management_system_name: order.management_system_name,
        status: order.status,
        approved: order.status === 'approved',
        admin_notes: order.admin_notes,
        reviewed_at: order.reviewed_at,
        updated_at: order.updated_at,
      });
    })
  );

  // --- Admin External System Orders Management (Staff can view/review/retry callback; delete Main Admin only) ---
  app.get(
    '/api/admin/external-orders',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawStatus = String(req.query.status || '').toLowerCase();
      const status: ExternalOrderStatus | undefined =
        rawStatus === 'pending' || rawStatus === 'approved' || rawStatus === 'rejected'
          ? rawStatus
          : undefined;
      const systemId =
        typeof req.query.systemId === 'string' && req.query.systemId.trim()
          ? req.query.systemId.trim()
          : undefined;
      const orders = await listExternalOrders({ status, managementSystemId: systemId });
      res.json({ orders });
    })
  );

  app.patch(
    '/api/admin/external-orders/:id',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getExternalOrderById(id);
      if (!existing) {
        res.status(404).json({ error: 'External order not found.' });
        return;
      }

      const nextStatusRaw = String(req.body?.status || '').toLowerCase();
      if (nextStatusRaw !== 'approved' && nextStatusRaw !== 'rejected' && nextStatusRaw !== 'pending') {
        res.status(400).json({ error: 'Status must be pending, approved, or rejected.' });
        return;
      }
      const nextStatus: ExternalOrderStatus = nextStatusRaw;
      const adminNotes =
        typeof req.body?.admin_notes === 'string'
          ? req.body.admin_notes.trim().slice(0, 500)
          : existing.admin_notes;
      const nowIso = new Date().toISOString();

      let callbackStatus = existing.callback_status;
      let callbackLastError = existing.callback_last_error;
      let callbackSentAt = existing.callback_sent_at;

      if (nextStatus === 'approved' || nextStatus === 'rejected') {
        const integration = await getAnyIntegrationCallback(existing.management_system_id);
        if (integration?.callback_url) {
          const delivery = await deliverOrderStatusWebhook({
            callbackUrl: integration.callback_url,
            callbackSecret: integration.callback_secret,
            event: nextStatus === 'approved' ? 'order.approved' : 'order.rejected',
            payload: {
              order_id: existing.id,
              external_order_id: existing.external_order_id,
              management_system_id: existing.management_system_id,
              management_system_name: existing.management_system_name,
              status: nextStatus,
              approved: nextStatus === 'approved',
              customer_name: existing.customer_name,
              customer_email: existing.customer_email,
              plan_name: existing.plan_name,
              amount: existing.amount,
              currency: existing.currency,
              trx_id: existing.trx_id,
              admin_notes: adminNotes,
              reviewed_at: nowIso,
            },
          });
          if (delivery.ok) {
            callbackStatus = 'sent';
            callbackLastError = '';
            callbackSentAt = nowIso;
          } else {
            callbackStatus = 'failed';
            callbackLastError = delivery.error || 'Webhook delivery failed.';
          }
        } else {
          callbackStatus = 'skipped';
          callbackLastError = '';
        }
      }

      const updated = await updateExternalOrder(id, {
        status: nextStatus,
        admin_notes: adminNotes,
        reviewed_by_name:
          req.user!.name || (req.user!.role === 'sub_admin' ? 'Sub-Admin' : 'Main Admin'),
        reviewed_at: nowIso,
        callback_status: callbackStatus,
        callback_last_error: callbackLastError,
        callback_sent_at: callbackSentAt,
      });

      if (!updated) {
        res.status(404).json({ error: 'External order not found.' });
        return;
      }

      if (nextStatus === 'approved' || nextStatus === 'rejected') {
        await logStaffActivity(req.user!, {
          action:
            nextStatus === 'approved' ? 'external_order_approved' : 'external_order_rejected',
          entityType: 'external_order',
          entityId: updated.id,
          entityLabel: `${updated.management_system_name} #${updated.external_order_id}`,
          summary: `${nextStatus === 'approved' ? 'Approved' : 'Rejected'} external order #${updated.external_order_id} from ${updated.management_system_name}`,
          previousData: { status: existing.status, admin_notes: existing.admin_notes },
          updatedData: {
            status: updated.status,
            admin_notes: updated.admin_notes,
            callback_status: updated.callback_status,
          },
        });
      }

      res.json({ order: updated });
    })
  );

  app.post(
    '/api/admin/external-orders/:id/retry-callback',
    requireAdminStaff,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getExternalOrderById(id);
      if (!existing) {
        res.status(404).json({ error: 'External order not found.' });
        return;
      }
      if (existing.status === 'pending') {
        res.status(400).json({ error: 'Approve or reject the order before sending a callback.' });
        return;
      }
      const integration = await getAnyIntegrationCallback(existing.management_system_id);
      if (!integration?.callback_url) {
        res.status(400).json({
          error: 'No callback URL configured for this management system.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const delivery = await deliverOrderStatusWebhook({
        callbackUrl: integration.callback_url,
        callbackSecret: integration.callback_secret,
        event: existing.status === 'approved' ? 'order.approved' : 'order.rejected',
        payload: {
          order_id: existing.id,
          external_order_id: existing.external_order_id,
          management_system_id: existing.management_system_id,
          management_system_name: existing.management_system_name,
          status: existing.status,
          approved: existing.status === 'approved',
          customer_name: existing.customer_name,
          customer_email: existing.customer_email,
          plan_name: existing.plan_name,
          amount: existing.amount,
          currency: existing.currency,
          trx_id: existing.trx_id,
          admin_notes: existing.admin_notes,
          reviewed_at: existing.reviewed_at || nowIso,
        },
      });

      const updated = await updateExternalOrder(id, {
        callback_status: delivery.ok ? 'sent' : 'failed',
        callback_last_error: delivery.ok ? '' : delivery.error || 'Webhook delivery failed.',
        callback_sent_at: delivery.ok ? nowIso : existing.callback_sent_at,
      });

      res.json({ ok: delivery.ok, order: updated, error: delivery.error });
    })
  );

  app.delete(
    '/api/admin/external-orders/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '').trim();
      const existing = await getExternalOrderById(id);
      if (!existing) {
        res.status(404).json({ error: 'External order not found.' });
        return;
      }
      const deleted = await deleteExternalOrderById(id);
      if (!deleted) {
        res.status(404).json({ error: 'External order not found.' });
        return;
      }

      await logStaffActivity(req.user!, {
        action: 'external_order_deleted',
        entityType: 'external_order',
        entityId: id,
        entityLabel: `${existing.management_system_name} #${existing.external_order_id}`,
        summary: `Deleted external order #${existing.external_order_id} from ${existing.management_system_name}`,
        previousData: {
          management_system_name: existing.management_system_name,
          external_order_id: existing.external_order_id,
          customer_name: existing.customer_name,
          amount: existing.amount,
          status: existing.status,
        },
        updatedData: null,
      });

      res.json({ ok: true });
    })
  );

  app.all('/api/admin/external-orders*', requireMainAdmin, (_req, res) => {
    res.status(405).json({ error: 'Method not allowed.' });
  });

  // --- Public AI Chatbot (Groq server-side proxy with live catalog context) ---
  const CHAT_WINDOW_MS = 5 * 60 * 1000;
  const CHAT_MAX_REQUESTS = 20;
  const chatAttempts = new Map<string, number[]>();
  let cachedChatContext: { expiresAt: number; data: ChatbotContextSnapshot } | null = null;

  function isChatRateLimited(req: Request): boolean {
    const key = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    const now = Date.now();
    if (chatAttempts.size > 2000) {
      for (const [k, list] of chatAttempts.entries()) {
        const fresh = list.filter((ts) => now - ts < CHAT_WINDOW_MS);
        if (fresh.length === 0) chatAttempts.delete(k);
        else chatAttempts.set(k, fresh);
      }
    }
    const attempts = (chatAttempts.get(key) || []).filter((ts) => now - ts < CHAT_WINDOW_MS);
    if (attempts.length >= CHAT_MAX_REQUESTS) {
      chatAttempts.set(key, attempts);
      return true;
    }
    attempts.push(now);
    chatAttempts.set(key, attempts);
    return false;
  }

  async function getChatContextSnapshot(): Promise<ChatbotContextSnapshot> {
    const now = Date.now();
    if (cachedChatContext && now < cachedChatContext.expiresAt) {
      return cachedChatContext.data;
    }
    const [templates, systems, waVal] = await Promise.all([
      listPublicTemplates('', '').catch(() => []),
      listManagementSystems({ activeOnly: true }).catch(() => []),
      getMeta('support_whatsapp').catch(() => null),
    ]);
    const rawWaSource =
      (waVal && waVal.trim()) || process.env.SUPPORT_WHATSAPP || '8801700000000';
    const rawDigits = rawWaSource.replace(/\D/g, '');
    const supportWhatsapp = /^01\d{9}$/.test(rawDigits) ? `88${rawDigits}` : rawDigits || '8801700000000';

    const data: ChatbotContextSnapshot = {
      templates: templates.map((tpl) => ({
        slug: String(tpl.slug || ''),
        name_en: String(tpl.name_en || ''),
        name_bn: String(tpl.name_bn || ''),
        category: String(tpl.category || ''),
        price_setup: Number(tpl.price_setup || 0),
        live_demo_url: String(tpl.live_demo_url || ''),
        tech_stack: Array.isArray(tpl.tech_stack) ? tpl.tech_stack.map(String) : [],
        tagline_en: String(tpl.tagline_en || ''),
        tagline_bn: String(tpl.tagline_bn || ''),
      })),
      managementSystems: systems.map((sys) => ({
        name: String(sys.name || ''),
        description: String(sys.description || ''),
        destination_url: String(sys.destination_url || ''),
      })),
      supportWhatsapp,
    };

    cachedChatContext = { expiresAt: now + 60_000, data };
    return data;
  }

  app.post(
    '/api/chat',
    asyncHandler(async (req, res) => {
      if (isChatRateLimited(req)) {
        res.status(429).json({
          error: 'Too many messages sent in a short time. Please wait a moment and try again.',
        });
        return;
      }

      const message = typeof req.body?.message === 'string' ? req.body.message : '';
      const history = sanitizeChatHistory(req.body?.history);
      const preferredLang = req.body?.lang === 'bn' ? 'bn' : 'en';
      const sessionId = normalizeChatSessionId(req.body?.sessionId);

      try {
        const [context, sessionUser] = await Promise.all([
          getChatContextSnapshot(),
          getSessionUser(req).catch(() => null),
        ]);
        const reply = await generateWebKinoChatReply({
          message,
          history,
          context,
          preferredLang,
        });
        // Persist chat log for Admin & Sub-Admin review (auto-removed after 2 days)
        try {
          await appendChatExchange({
            sessionId,
            userMessage: message,
            assistantReply: reply,
            lang: preferredLang,
            user: sessionUser
              ? {
                  name: sessionUser.name,
                  email: sessionUser.email,
                  role: sessionUser.role,
                }
              : null,
          });
        } catch (logErr) {
          console.warn(
            '[WebKino Chatbot] Failed to save chat log:',
            logErr instanceof Error ? logErr.message : logErr
          );
        }
        res.setHeader('Cache-Control', 'no-store');
        res.json({ reply, sessionId });
      } catch (err) {
        if (err instanceof ChatbotError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        throw err;
      }
    })
  );

  // Admin & Sub-Admin: view and manage AI chatbot conversation logs (2-day auto-expiry)
  app.get(
    '/api/admin/chat-logs',
    requireAdminStaff,
    asyncHandler(async (_req, res) => {
      const conversations = await listChatConversations();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ conversations, ttlHours: 48 });
    })
  );

  app.delete(
    '/api/admin/chat-logs/:id',
    requireMainAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id || '');
      if (!isValidChatSessionId(id)) {
        res.status(400).json({ error: 'Invalid conversation ID.' });
        return;
      }
      const deleted = await deleteChatConversation(id);
      if (!deleted) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      res.json({ ok: true });
    })
  );

  app.delete(
    '/api/admin/chat-logs',
    requireMainAdmin,
    asyncHandler(async (_req, res) => {
      const deletedCount = await clearAllChatConversations();
      res.json({ ok: true, deletedCount });
    })
  );

  startChatLogAutoCleanup();

  // Unknown API route fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralized API error handler (never leaks internals)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (req.path.startsWith('/api')) {
      console.error(`[WebKino API Error] ${req.method} ${req.path}:`, err instanceof Error ? err.message : err);
      const message =
        err instanceof StoreError
          ? err.message
          : 'Something went wrong while saving your request. Please try again.';
      res.status(500).json({ error: message });
      return;
    }
    next(err);
  });

  // Vite middleware in dev / static build in prod / JSON fallback in backend-only mode
  if (isBackendOnly) {
    app.use((_req, res) => {
      res.status(404).json({ error: 'Not found.' });
    });
  } else if (process.env.NODE_ENV === 'production' && hasDistBuild) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  if (process.env.VERCEL !== '1') {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`WebKino server running on 0.0.0.0:${PORT} (storage=${getStorageMode()})`);
    });
  }

export default app;
