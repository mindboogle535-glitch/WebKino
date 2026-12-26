import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type UserRole = 'customer' | 'admin' | 'sub_admin';
export type TemplateCategory = 'fashion' | 'electronics' | 'grocery' | 'cosmetics';
export type PackageType = 'code' | 'setup';
export type PaymentMethod = 'bkash' | 'nagad';
export type OrderStatus =
  | 'pending'
  | 'verified'
  | 'delivered'
  | 'in_progress'
  | 'live'
  | 'rejected';
export type TicketStatus = 'open' | 'answered' | 'closed';

const DATA_DIR = process.env.VERCEL === '1' ? path.resolve('/tmp', 'data') : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
} catch {
  // Ignore read-only filesystem errors in serverless environments
}

const DB_PATH = path.join(DATA_DIR, 'webkino.sqlite');
let dbInstance: any;
try {
  dbInstance = new Database(DB_PATH);
  dbInstance.pragma('journal_mode = WAL');
  dbInstance.pragma('foreign_keys = ON');
} catch (err) {
  console.warn('[DB] SQLite unavailable (read-only filesystem on serverless):', err);
  dbInstance = {
    exec: () => {},
    pragma: () => {},
    prepare: () => ({ get: () => undefined, all: () => [], run: () => ({ changes: 0 }) }),
    transaction: (fn: any) => fn,
  };
}
export const db = dbInstance;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateLicenseKey(slug: string): string {
  const prefix = slug.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4).padEnd(4, 'X');
  const seg1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seg3 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `WK-${prefix}-${seg1}-${seg2}-${seg3}`;
}

export function initDatabase(options?: { skipSeed?: boolean }): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('customer', 'admin')) DEFAULT 'customer',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL CHECK(category IN ('fashion', 'electronics', 'grocery', 'cosmetics')),
      name_en TEXT NOT NULL,
      name_bn TEXT NOT NULL,
      tagline_en TEXT NOT NULL,
      tagline_bn TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_bn TEXT NOT NULL,
      price_code INTEGER NOT NULL,
      price_setup INTEGER NOT NULL,
      tech_stack TEXT NOT NULL,
      features_en TEXT NOT NULL,
      features_bn TEXT NOT NULL,
      image_url TEXT NOT NULL,
      image_urls TEXT NOT NULL DEFAULT '[]',
      accent_color TEXT NOT NULL DEFAULT '#1D4ED8',
      live_demo_url TEXT NOT NULL DEFAULT '',
      github_repo TEXT NOT NULL DEFAULT '',
      github_ref TEXT NOT NULL DEFAULT 'main',
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      template_id INTEGER NOT NULL,
      package_type TEXT NOT NULL CHECK(package_type IN ('code', 'setup')),
      amount INTEGER NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('bkash', 'nagad', 'rocket', 'bank')),
      sender_number TEXT NOT NULL,
      trx_id TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      customer_notes TEXT DEFAULT '',
      status TEXT NOT NULL CHECK(status IN ('pending', 'verified', 'delivered', 'in_progress', 'live', 'rejected')) DEFAULT 'pending',
      license_key TEXT,
      download_count INTEGER NOT NULL DEFAULT 0,
      max_downloads INTEGER NOT NULL DEFAULT 5,
      admin_notes TEXT DEFAULT '',
      setup_store_name TEXT DEFAULT '',
      setup_logo_url TEXT DEFAULT '',
      setup_domain_info TEXT DEFAULT '',
      setup_contact_info TEXT DEFAULT '',
      setup_submitted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      order_id INTEGER,
      subject TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('open', 'answered', 'closed')) DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      sender_role TEXT NOT NULL CHECK(sender_role IN ('customer', 'admin')),
      sender_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deleted_template_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_bn TEXT NOT NULL,
      order_count INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sub_admins (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      user_id TEXT NOT NULL UNIQUE,
      firebase_uid TEXT NOT NULL UNIQUE,
      firebase_email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'sub_admin' CHECK(role = 'sub_admin'),
      is_active INTEGER NOT NULL DEFAULT 1,
      auth_version INTEGER NOT NULL DEFAULT 1,
      created_by_id INTEGER,
      created_by_name TEXT NOT NULL DEFAULT 'Main Admin',
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sub_admin_sessions (
      token_hash TEXT PRIMARY KEY,
      sub_admin_id TEXT NOT NULL,
      auth_version INTEGER NOT NULL DEFAULT 1,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (sub_admin_id) REFERENCES sub_admins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id TEXT PRIMARY KEY,
      actor_role TEXT NOT NULL CHECK(actor_role IN ('admin', 'sub_admin')),
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      entity_label TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      previous_data TEXT,
      updated_data TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      discount_percent INTEGER NOT NULL CHECK(discount_percent >= 1 AND discount_percent <= 100),
      is_active INTEGER NOT NULL DEFAULT 1,
      usage_count INTEGER NOT NULL DEFAULT 0,
      created_by_role TEXT NOT NULL CHECK(created_by_role IN ('admin', 'sub_admin')),
      created_by_id TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_ratings (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE,
      user_name TEXT NOT NULL,
      user_email TEXT NOT NULL DEFAULT '',
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS management_systems (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'LayoutGrid',
      destination_url TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('active', 'inactive')) DEFAULT 'active',
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS management_system_integrations (
      management_system_id TEXT PRIMARY KEY,
      api_key_hash TEXT NOT NULL,
      api_key_prefix TEXT NOT NULL,
      api_key_encrypted TEXT NOT NULL DEFAULT '',
      callback_url TEXT NOT NULL DEFAULT '',
      callback_secret TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (management_system_id) REFERENCES management_systems(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS standalone_api_keys (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL DEFAULT 'External System',
      api_key_hash TEXT NOT NULL,
      api_key_prefix TEXT NOT NULL,
      api_key_encrypted TEXT NOT NULL DEFAULT '',
      callback_url TEXT NOT NULL DEFAULT '',
      callback_secret TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS external_orders (
      id TEXT PRIMARY KEY,
      management_system_id TEXT NOT NULL,
      management_system_name TEXT NOT NULL,
      external_order_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL DEFAULT '',
      plan_name TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'BDT',
      payment_method TEXT NOT NULL DEFAULT '',
      sender_number TEXT NOT NULL DEFAULT '',
      trx_id TEXT NOT NULL DEFAULT '',
      customer_notes TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')) DEFAULT 'pending',
      admin_notes TEXT NOT NULL DEFAULT '',
      callback_status TEXT NOT NULL DEFAULT 'none',
      callback_last_error TEXT NOT NULL DEFAULT '',
      callback_sent_at TEXT,
      reviewed_by_name TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(management_system_id, external_order_id)
    );

    CREATE TABLE IF NOT EXISTS chatbot_conversations (
      id TEXT PRIMARY KEY,
      visitor_type TEXT NOT NULL CHECK(visitor_type IN ('guest', 'user')) DEFAULT 'guest',
      user_name TEXT NOT NULL DEFAULT '',
      user_email TEXT NOT NULL DEFAULT '',
      user_role TEXT NOT NULL DEFAULT 'guest',
      lang TEXT NOT NULL DEFAULT 'bn',
      message_count INTEGER NOT NULL DEFAULT 0,
      last_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chatbot_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES chatbot_conversations(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sub_admin_sessions_sa ON sub_admin_sessions(sub_admin_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_user ON tickets(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_ticket ON ticket_messages(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON admin_activity_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_actor ON admin_activity_logs(actor_id);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON admin_activity_logs(action);
    CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
    CREATE INDEX IF NOT EXISTS idx_service_ratings_created ON service_ratings(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_management_systems_status_order ON management_systems(status, display_order);
    CREATE INDEX IF NOT EXISTS idx_external_orders_status_created ON external_orders(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_external_orders_system ON external_orders(management_system_id);
    CREATE INDEX IF NOT EXISTS idx_chatbot_conv_updated ON chatbot_conversations(updated_at_ms DESC);
    CREATE INDEX IF NOT EXISTS idx_chatbot_msg_conv ON chatbot_messages(conversation_id);
  `);

  // Safe idempotent migration for GitHub source delivery columns
  const tplColumns = db.prepare('PRAGMA table_info(templates)').all() as Array<{ name: string }>;
  const colNames = new Set(tplColumns.map((c) => c.name));
  if (!colNames.has('github_repo')) {
    db.exec("ALTER TABLE templates ADD COLUMN github_repo TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('github_ref')) {
    db.exec("ALTER TABLE templates ADD COLUMN github_ref TEXT NOT NULL DEFAULT 'main'");
  }
  if (!colNames.has('live_demo_url')) {
    db.exec("ALTER TABLE templates ADD COLUMN live_demo_url TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has('is_deleted')) {
    db.exec('ALTER TABLE templates ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('deleted_at')) {
    db.exec('ALTER TABLE templates ADD COLUMN deleted_at TEXT');
  }
  if (!colNames.has('image_urls')) {
    db.exec("ALTER TABLE templates ADD COLUMN image_urls TEXT NOT NULL DEFAULT '[]'");
  }

  // Safe idempotent migration for coupon discount columns on orders
  const orderColumns = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  const orderColNames = new Set(orderColumns.map((c) => c.name));
  if (!orderColNames.has('coupon_code')) {
    db.exec("ALTER TABLE orders ADD COLUMN coupon_code TEXT NOT NULL DEFAULT ''");
  }
  if (!orderColNames.has('discount_percent')) {
    db.exec('ALTER TABLE orders ADD COLUMN discount_percent INTEGER NOT NULL DEFAULT 0');
  }
  if (!orderColNames.has('original_amount')) {
    db.exec('ALTER TABLE orders ADD COLUMN original_amount INTEGER');
  }
  if (!orderColNames.has('discount_amount')) {
    db.exec('ALTER TABLE orders ADD COLUMN discount_amount INTEGER NOT NULL DEFAULT 0');
  }

  // Safe idempotent migration for encrypted recoverable API key columns
  const sysIntegCols = db.prepare('PRAGMA table_info(management_system_integrations)').all() as Array<{ name: string }>;
  if (!sysIntegCols.some((c) => c.name === 'api_key_encrypted')) {
    db.exec("ALTER TABLE management_system_integrations ADD COLUMN api_key_encrypted TEXT NOT NULL DEFAULT ''");
  }
  const standaloneKeyCols = db.prepare('PRAGMA table_info(standalone_api_keys)').all() as Array<{ name: string }>;
  if (!standaloneKeyCols.some((c) => c.name === 'api_key_encrypted')) {
    db.exec("ALTER TABLE standalone_api_keys ADD COLUMN api_key_encrypted TEXT NOT NULL DEFAULT ''");
  }

  // Clean expired sessions on boot
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('DELETE FROM sub_admin_sessions WHERE expires_at < ?').run(Date.now());

  if (!options?.skipSeed) {
    seedData();
  }
}

function seedData(): void {
  // Never auto-promote email accounts to admin or seed demo customer logins on boot;
  // admin role is strictly reserved for the dedicated admin account, and customers sign up via Firebase Auth.

  // One-time seed guard: once initialized, deleting all templates/orders/tickets
  // from the admin panel must NOT cause demo data to re-appear on server restart.
  const seededFlag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'seeded_v1'")
    .get() as { value: string } | undefined;

  if (seededFlag?.value === '1') {
    return;
  }

  // Seed 4 realistic e-commerce templates only on a brand-new empty database
  const templateCount = db.prepare('SELECT COUNT(*) as count FROM templates').get() as {
    count: number;
  };
  const orderCountBeforeSeed = db.prepare('SELECT COUNT(*) as count FROM orders').get() as {
    count: number;
  };
  const ticketCountBeforeSeed = db.prepare('SELECT COUNT(*) as count FROM tickets').get() as {
    count: number;
  };

  // If this database already has any records, mark it as seeded and skip demo inserts.
  if (templateCount.count > 0 || orderCountBeforeSeed.count > 0 || ticketCountBeforeSeed.count > 0) {
    db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_v1', '1')").run();
    return;
  }

  if (templateCount.count === 0) {
    const insertTemplate = db.prepare(`
      INSERT INTO templates (
        slug, category, name_en, name_bn, tagline_en, tagline_bn,
        description_en, description_bn, price_code, price_setup,
        tech_stack, features_en, features_bn, image_url, accent_color
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedTemplates = [
      {
        slug: 'atelier-loom',
        category: 'fashion',
        name_en: 'Atelier Loom',
        name_bn: 'অ্যাটেলিয়ার লুম',
        tagline_en: 'Editorial storefront for apparel, boutiques, and leather goods.',
        tagline_bn: 'পোশাক, বুটিক ও লেদার পণ্যের জন্য আধুনিক ই-কমার্স স্টোরফ্রন্ট।',
        description_en:
          'Built for high-converting fashion brands across Bangladesh and global markets. Features size & color swatch selection, lookbook collections, quick-view drawer, cash-on-delivery checkout, and mobile-first speed.',
        description_bn:
          'বাংলাদেশ ও আন্তর্জাতিক ফ্যাশন ব্র্যান্ডের জন্য তৈরি। সাইজ ও কালার সিলেকশন, লুকবুক কালেকশন, কুইক-ভিউ ড্রয়ার, ক্যাশ অন ডেলিভারি চেকআউট এবং দ্রুত মোবাইল পারফরম্যান্স।',
        price_code: 14500,
        price_setup: 14500,
        tech_stack: ['React', 'Tailwind CSS', 'Node.js', 'SQLite'],
        features_en: [
          'Size and color variant matrix with stock states',
          'Slide-over cart drawer with live shipping calculator',
          'Cash on Delivery & manual mobile banking checkout',
          'Order tracking page and invoice print view',
          'Full Bengali & English localization ready',
          'SEO-optimized collection pages and fast image loading',
        ],
        features_bn: [
          'স্টক স্ট্যাটাসসহ সাইজ ও কালার ভ্যারিয়েন্ট ম্যাট্রিক্স',
          'লাইভ শিপিং ক্যালকুলেটরসহ স্লাইড-ওভার কার্ট ড্রয়ার',
          'ক্যাশ অন ডেলিভারি ও মোবাইল ব্যাংকিং চেকআউট',
          'অর্ডার ট্র্যাকিং পেজ ও প্রিন্টেবল ইনভয়েস',
          'বাংলা ও ইংরেজি দুই ভাষার সম্পূর্ণ সাপোর্ট',
          'এসইও-অপ্টিমাইজড কালেকশন পেজ ও দ্রুত লোডিং',
        ],
        image_url: '/src/assets/images/template_fashion_store_1797667002912.jpg',
        accent_color: '#18181B',
      },
      {
        slug: 'circuit-haus',
        category: 'electronics',
        name_en: 'Circuit Haus',
        name_bn: 'সার্কিট হাউস',
        tagline_en: 'Precision gadget shop with spec comparisons and warranty tracking.',
        tagline_bn: 'স্পেসিফিকেশন তুলনা ও ওয়ারেন্টি ট্র্যাকিংসহ গ্যাজেট শপ।',
        description_en:
          'Engineered for audio gear, smartwatches, mobile accessories, and PC hardware retailers. Includes technical spec tables, side-by-side filtering, EMI estimator, and verified warranty registration flow.',
        description_bn:
          'অডিও গিয়ার, স্মার্টওয়াচ, মোবাইল অ্যাক্সেসরিজ ও পিসি হার্ডওয়্যার বিক্রেতাদের জন্য উপযোগী। টেকনিক্যাল স্পেক টেবিল, স্মার্ট ফিল্টারিং এবং ওয়ারেন্টি রেজিস্ট্রেশন সিস্টেম।',
        price_code: 16500,
        price_setup: 16500,
        tech_stack: ['TypeScript', 'React', 'Tailwind CSS', 'SQLite'],
        features_en: [
          'Technical specification grid and filter sidebar',
          'Warranty badge and serial lookup page',
          'Installment / EMI monthly payment estimator',
          'Multi-warehouse stock indicator and fast search',
          'bKash & Nagad manual confirmation flow',
          'Clean admin inventory table with quick edits',
        ],
        features_bn: [
          'টেকনিক্যাল স্পেসিফিকেশন গ্রিড ও ফিল্টার সাইডবার',
          'ওয়ারেন্টি তথ্য ও সিরিয়াল লুকআপ পেজ',
          'মাসিক কিস্তি / ইএমআই ক্যালকুলেটর',
          'দ্রুত সার্চ ও স্টক আপডেট সিস্টেম',
          'বিকাশ ও নগদ ম্যানুয়াল চেকআউট',
          'সহজ অ্যাডমিন ইনভেন্টরি ম্যানেজমেন্ট টেবিল',
        ],
        image_url: '/src/assets/images/template_electronics_store_1797667003147.jpg',
        accent_color: '#1D4ED8',
      },
      {
        slug: 'harvest-crate',
        category: 'grocery',
        name_en: 'Harvest Crate',
        name_bn: 'হারভেস্ট ক্রেট',
        tagline_en: 'Fresh grocery and organic pantry ordering with delivery slots.',
        tagline_bn: 'ডেলিভারি স্লটসহ ফ্রেশ গ্রোসারি ও অর্গানিক শপ টেমপ্লেট।',
        description_en:
          'Ideal for daily grocery stores, organic food brands, bakeries, and farm-to-door subscriptions. Features unit weight selectors, instant quantity steppers right on the grid, and scheduled delivery windows.',
        description_bn:
          'নিত্যপ্রয়োজনীয় বাজার, অর্গানিক ফুড, বেকারি ও ফার্ম-টু-ডোর ডেলিভারির জন্য আদর্শ। ওজন নির্বাচন, সরাসরি গ্রিডে পরিমাণ বাড়ানো-কমানো ও নির্ধারিত ডেলিভারি স্লট।',
        price_code: 13500,
        price_setup: 13500,
        tech_stack: ['React', 'Express', 'Tailwind CSS', 'SQLite'],
        features_en: [
          'Inline quantity steppers on every product card',
          'Weight/pack unit toggles (500g, 1kg, bundle)',
          'Scheduled morning/evening delivery slot picker',
          'Repeat order button for weekly essentials',
          'Minimum order & free delivery threshold progress',
          'Print-ready packing slip for delivery riders',
        ],
        features_bn: [
          'প্রতিটি প্রোডাক্ট কার্ডে সরাসরি পরিমাণ কন্ট্রোল',
          'ওজন ও প্যাক নির্বাচন (৫০০ গ্রাম, ১ কেজি, বান্ডেল)',
          'সকাল/বিকাল নির্ধারিত ডেলিভারি স্লট পছন্দ করার সুবিধা',
          'সাপ্তাহিক বাজারের জন্য রিপিট অর্ডার বাটন',
          'ফ্রি ডেলিভারি থ্রেশহোল্ড প্রগ্রেস ইন্ডিকেটর',
          'ডেলিভারি রাইডারের জন্য প্রিন্টেবল প্যাকিং স্লিপ',
        ],
        image_url: '/src/assets/images/template_grocery_store_1797667002144.jpg',
        accent_color: '#15803D',
      },
      {
        slug: 'flora-apothecary',
        category: 'cosmetics',
        name_en: 'Flora Apothecary',
        name_bn: 'ফ্লোরা অ্যাপোথেকারি',
        tagline_en: 'Clean skincare and beauty storefront with routine bundles.',
        tagline_bn: 'রুটিন বান্ডেলসহ স্কিনকেয়ার ও কসমেটিক্স স্টোরফ্রন্ট।',
        description_en:
          'Crafted for skincare lines, organic beauty shops, and fragrance boutiques. Highlight key botanical ingredients, skin-type filters, curated routine bundles, and authentic customer reviews.',
        description_bn:
          'স্কিনকেয়ার ব্র্যান্ড, অর্গানিক বিউটি শপ ও পারফিউম বুটিকের জন্য তৈরি। উপাদান তালিকা, স্কিন-টাইপ ফিল্টার, রুটিন বান্ডেল এবং ক্রেতাদের রিভিউ প্রদর্শনের সুবিধা।',
        price_code: 15000,
        price_setup: 15000,
        tech_stack: ['React', 'TypeScript', 'Tailwind CSS', 'SQLite'],
        features_en: [
          'Skin type & concern filtering across catalog',
          'Ingredient transparency & usage step accordions',
          'Build-your-routine bundle discount drawer',
          'Shade and volume selector with instant price update',
          'Manual bKash/Nagad & COD checkout',
          'Verified buyer review cards and FAQ blocks',
        ],
        features_bn: [
          'স্কিন টাইপ ও প্রয়োজন অনুযায়ী ক্যাটালগ ফিল্টার',
          'উপাদান তালিকা ও ব্যবহারবিধি অ্যাকর্ডিয়ন',
          'রুটিন বান্ডেল ডিসকাউন্ট ও কুইক-অ্যাড ড্রয়ার',
          'শেড ও ভলিউম সিলেকশনে তাৎক্ষণিক দাম আপডেট',
          'বিকাশ/নগদ ও ক্যাশ অন ডেলিভারি চেকআউট',
          'ভেরিফায়েড ক্রেতা রিভিউ ও সাধারণ জিজ্ঞাসা সেকশন',
        ],
        image_url: '/src/assets/images/template_cosmetics_store_1797667004138.jpg',
        accent_color: '#475569',
      },
    ];

    for (const tpl of seedTemplates) {
      insertTemplate.run(
        tpl.slug,
        tpl.category,
        tpl.name_en,
        tpl.name_bn,
        tpl.tagline_en,
        tpl.tagline_bn,
        tpl.description_en,
        tpl.description_bn,
        tpl.price_code,
        tpl.price_setup,
        JSON.stringify(tpl.tech_stack),
        JSON.stringify(tpl.features_en),
        JSON.stringify(tpl.features_bn),
        tpl.image_url,
        tpl.accent_color
      );
    }
  }

  db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_v1', '1')").run();
}
