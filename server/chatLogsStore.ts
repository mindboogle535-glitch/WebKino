import crypto from 'crypto';
import { db } from './db.js';
import { META_BUCKET, isSupabaseConfigured, supabase } from './supabase.js';

export const CHAT_LOG_TTL_MS = 2 * 24 * 60 * 60 * 1000; // 2 days (48 hours)
const MAX_MESSAGES_PER_CONVERSATION = 80;
const MAX_MESSAGE_CONTENT_CHARS = 2000;
const MAX_CONVERSATIONS_RETURNED = 150;
const CHAT_LOGS_PREFIX = 'chat_logs';
const CLEANUP_THROTTLE_MS = 10 * 60 * 1000; // 10 minutes
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export interface ChatLogMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface ChatConversationLog {
  id: string;
  visitor_type: 'guest' | 'user';
  user_name: string;
  user_email: string;
  user_role: 'guest' | 'customer' | 'admin' | 'sub_admin';
  lang: 'bn' | 'en';
  message_count: number;
  last_message: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
  messages: ChatLogMessage[];
}

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
let lastPurgeAt = 0;
let cleanupTimer: ReturnType<typeof setInterval> | null = null;
const memoryCache = new Map<string, ChatConversationLog>();

export function normalizeChatSessionId(raw: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (SESSION_ID_RE.test(trimmed)) {
      return trimmed;
    }
  }
  return crypto.randomUUID();
}

export function isValidChatSessionId(raw: unknown): raw is string {
  return typeof raw === 'string' && SESSION_ID_RE.test(raw.trim());
}

function isExpired(updatedAtIso: string, nowMs = Date.now()): boolean {
  const ts = Date.parse(updatedAtIso);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts >= CHAT_LOG_TTL_MS;
}

function getStoragePath(id: string): string {
  return `${CHAT_LOGS_PREFIX}/${id}.json`;
}

function sanitizeText(text: string, maxLen: number): string {
  return String(text || '')
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeRecord(raw: unknown): ChatConversationLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidChatSessionId(obj.id)) return null;
  const updatedAt = typeof obj.updated_at === 'string' ? obj.updated_at : '';
  const createdAt = typeof obj.created_at === 'string' ? obj.created_at : updatedAt;
  if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) return null;

  const rawMessages = Array.isArray(obj.messages) ? obj.messages : [];
  const messages: ChatLogMessage[] = [];
  for (const m of rawMessages.slice(-MAX_MESSAGES_PER_CONVERSATION)) {
    if (!m || typeof m !== 'object') continue;
    const msg = m as Record<string, unknown>;
    const role = msg.role === 'assistant' ? 'assistant' : msg.role === 'user' ? 'user' : null;
    const content = typeof msg.content === 'string' ? sanitizeText(msg.content, MAX_MESSAGE_CONTENT_CHARS) : '';
    if (!role || !content) continue;
    messages.push({
      id: typeof msg.id === 'string' && msg.id ? msg.id.slice(0, 64) : crypto.randomUUID(),
      role,
      content,
      created_at:
        typeof msg.created_at === 'string' && Number.isFinite(Date.parse(msg.created_at))
          ? msg.created_at
          : updatedAt,
    });
  }

  const updatedMs = Date.parse(updatedAt);
  const expiresAt = new Date(updatedMs + CHAT_LOG_TTL_MS).toISOString();
  const visitorType = obj.visitor_type === 'user' ? 'user' : 'guest';
  const rawRole = typeof obj.user_role === 'string' ? obj.user_role : 'guest';
  const userRole: ChatConversationLog['user_role'] =
    rawRole === 'customer' || rawRole === 'admin' || rawRole === 'sub_admin' ? rawRole : 'guest';
  const lastMsg = messages.length > 0 ? messages[messages.length - 1].content : '';

  return {
    id: obj.id.trim(),
    visitor_type: visitorType,
    user_name: typeof obj.user_name === 'string' ? sanitizeText(obj.user_name, 120) : '',
    user_email: typeof obj.user_email === 'string' ? sanitizeText(obj.user_email, 160) : '',
    user_role: userRole,
    lang: obj.lang === 'en' ? 'en' : 'bn',
    message_count: messages.length,
    last_message: lastMsg.slice(0, 180),
    created_at: createdAt,
    updated_at: updatedAt,
    expires_at: expiresAt,
    messages,
  };
}

async function readConversationFromSupabase(id: string): Promise<ChatConversationLog | null> {
  if (!supabase) return null;
  const cached = memoryCache.get(id);
  if (cached && !isExpired(cached.updated_at)) {
    return cached;
  }
  const { data, error } = await supabase.storage.from(META_BUCKET).download(getStoragePath(id));
  if (error || !data) return null;
  try {
    const parsed = JSON.parse(await data.text());
    const rec = normalizeRecord(parsed);
    if (!rec) return null;
    if (isExpired(rec.updated_at)) {
      memoryCache.delete(id);
      supabase.storage.from(META_BUCKET).remove([getStoragePath(id)]).catch(() => {});
      return null;
    }
    memoryCache.set(id, rec);
    return rec;
  } catch {
    return null;
  }
}

async function saveConversationToSupabase(record: ChatConversationLog): Promise<void> {
  if (!supabase) return;
  memoryCache.set(record.id, record);
  const payload = Buffer.from(JSON.stringify(record), 'utf-8');
  const { error } = await supabase.storage.from(META_BUCKET).upload(getStoragePath(record.id), payload, {
    contentType: 'application/json',
    upsert: true,
    cacheControl: '0',
  });
  if (error) {
    throw new Error(`Failed to persist chat log to Supabase Storage: ${error.message}`);
  }
}

function readConversationFromSqlite(id: string): ChatConversationLog | null {
  const row = db
    .prepare(
      `SELECT id, visitor_type, user_name, user_email, user_role, lang, message_count, last_message, created_at, updated_at, updated_at_ms
       FROM chatbot_conversations WHERE id = ?`
    )
    .get(id) as
    | {
        id: string;
        visitor_type: string;
        user_name: string;
        user_email: string;
        user_role: string;
        lang: string;
        message_count: number;
        last_message: string;
        created_at: string;
        updated_at: string;
        updated_at_ms: number;
      }
    | undefined;
  if (!row) return null;
  if (Date.now() - row.updated_at_ms >= CHAT_LOG_TTL_MS) {
    db.prepare('DELETE FROM chatbot_conversations WHERE id = ?').run(id);
    return null;
  }
  const msgs = db
    .prepare(
      `SELECT id, role, content, created_at FROM chatbot_messages WHERE conversation_id = ? ORDER BY created_at ASC`
    )
    .all(id) as ChatLogMessage[];
  return normalizeRecord({ ...row, messages: msgs });
}

export async function purgeExpiredChatLogs(force = false): Promise<number> {
  const now = Date.now();
  if (!force && now - lastPurgeAt < CLEANUP_THROTTLE_MS) {
    return 0;
  }
  lastPurgeAt = now;
  const cutoffMs = now - CHAT_LOG_TTL_MS;
  let removed = 0;

  // Prune in-memory cache
  for (const [id, rec] of memoryCache.entries()) {
    if (isExpired(rec.updated_at, now)) {
      memoryCache.delete(id);
    }
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data: files, error } = await supabase.storage
        .from(META_BUCKET)
        .list(CHAT_LOGS_PREFIX, {
          limit: 500,
          sortBy: { column: 'updated_at', order: 'asc' },
        });
      if (!error && Array.isArray(files) && files.length > 0) {
        const toRemove: string[] = [];
        for (const file of files) {
          if (!file.name || !file.name.endsWith('.json')) continue;
          const id = file.name.slice(0, -5);
          if (!isValidChatSessionId(id)) continue;
          const fileTs = file.updated_at || file.created_at;
          const parsedMs = fileTs ? Date.parse(fileTs) : NaN;
          if (id.startsWith('test_guest_') || (Number.isFinite(parsedMs) && parsedMs < cutoffMs)) {
            toRemove.push(getStoragePath(id));
            memoryCache.delete(id);
          }
        }
        if (toRemove.length > 0) {
          const { error: rmErr } = await supabase.storage.from(META_BUCKET).remove(toRemove);
          if (!rmErr) removed += toRemove.length;
        }
      }
    } catch (err) {
      console.warn('[ChatLogs] Supabase expiry purge failed:', err instanceof Error ? err.message : err);
    }
    return removed;
  }

  try {
    const info = db.prepare('DELETE FROM chatbot_conversations WHERE updated_at_ms < ?').run(cutoffMs) as {
      changes?: number;
    };
    removed = Number(info?.changes || 0);
  } catch (err) {
    console.warn('[ChatLogs] SQLite expiry purge failed:', err instanceof Error ? err.message : err);
  }
  return removed;
}

export async function appendChatExchange(params: {
  sessionId: string;
  userMessage: string;
  assistantReply: string;
  lang: 'bn' | 'en';
  user?: { name?: string; email?: string; role?: string } | null;
}): Promise<string> {
  const sessionId = normalizeChatSessionId(params.sessionId);
  const nowMs = Date.now();
  const userTimeIso = new Date(nowMs).toISOString();
  const assistantTimeIso = new Date(nowMs + 1).toISOString();
  const userContent = sanitizeText(params.userMessage, MAX_MESSAGE_CONTENT_CHARS);
  const assistantContent = sanitizeText(params.assistantReply, MAX_MESSAGE_CONTENT_CHARS);
  if (!userContent || !assistantContent) return sessionId;

  const isSignedIn = Boolean(params.user && (params.user.email || params.user.name));
  const userName = isSignedIn ? sanitizeText(params.user?.name || '', 120) : '';
  const userEmail = isSignedIn ? sanitizeText(params.user?.email || '', 160) : '';
  const rawRole = params.user?.role;
  const userRole: ChatConversationLog['user_role'] =
    isSignedIn && (rawRole === 'customer' || rawRole === 'admin' || rawRole === 'sub_admin')
      ? rawRole
      : 'guest';

  const userMsg: ChatLogMessage = {
    id: crypto.randomUUID(),
    role: 'user',
    content: userContent,
    created_at: userTimeIso,
  };
  const assistantMsg: ChatLogMessage = {
    id: crypto.randomUUID(),
    role: 'assistant',
    content: assistantContent,
    created_at: assistantTimeIso,
  };

  if (isSupabaseConfigured && supabase) {
    const existing = await readConversationFromSupabase(sessionId);
    const mergedMessages = [...(existing?.messages || []), userMsg, assistantMsg].slice(
      -MAX_MESSAGES_PER_CONVERSATION
    );
    const record: ChatConversationLog = {
      id: sessionId,
      visitor_type: isSignedIn ? 'user' : existing?.visitor_type || 'guest',
      user_name: userName || existing?.user_name || '',
      user_email: userEmail || existing?.user_email || '',
      user_role: isSignedIn ? userRole : existing?.user_role || 'guest',
      lang: params.lang === 'en' ? 'en' : 'bn',
      message_count: mergedMessages.length,
      last_message: assistantContent.slice(0, 180),
      created_at: existing?.created_at || userTimeIso,
      updated_at: assistantTimeIso,
      expires_at: new Date(nowMs + 1 + CHAT_LOG_TTL_MS).toISOString(),
      messages: mergedMessages,
    };
    await saveConversationToSupabase(record);
    void purgeExpiredChatLogs(false);
    return sessionId;
  }

  // Local SQLite fallback
  const existing = readConversationFromSqlite(sessionId);
  const saveTx = db.transaction(() => {
    const newVisitorType = isSignedIn ? 'user' : existing?.visitor_type || 'guest';
    const newUserName = userName || existing?.user_name || '';
    const newUserEmail = userEmail || existing?.user_email || '';
    const newUserRole = isSignedIn ? userRole : existing?.user_role || 'guest';
    const createdAt = existing?.created_at || userTimeIso;
    const msgCount = Math.min(MAX_MESSAGES_PER_CONVERSATION, (existing?.message_count || 0) + 2);

    db.prepare(
      `INSERT INTO chatbot_conversations
        (id, visitor_type, user_name, user_email, user_role, lang, message_count, last_message, created_at, updated_at, updated_at_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         visitor_type = excluded.visitor_type,
         user_name = excluded.user_name,
         user_email = excluded.user_email,
         user_role = excluded.user_role,
         lang = excluded.lang,
         message_count = excluded.message_count,
         last_message = excluded.last_message,
         updated_at = excluded.updated_at,
         updated_at_ms = excluded.updated_at_ms`
    ).run(
      sessionId,
      newVisitorType,
      newUserName,
      newUserEmail,
      newUserRole,
      params.lang === 'en' ? 'en' : 'bn',
      msgCount,
      assistantContent.slice(0, 180),
      createdAt,
      assistantTimeIso,
      nowMs + 1
    );

    const insertMsg = db.prepare(
      `INSERT INTO chatbot_messages (id, conversation_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)`
    );
    insertMsg.run(userMsg.id, sessionId, userMsg.role, userMsg.content, userMsg.created_at);
    insertMsg.run(assistantMsg.id, sessionId, assistantMsg.role, assistantMsg.content, assistantMsg.created_at);
  });
  saveTx();
  void purgeExpiredChatLogs(false);
  return sessionId;
}

export async function listChatConversations(): Promise<ChatConversationLog[]> {
  await purgeExpiredChatLogs(true);
  const now = Date.now();

  if (isSupabaseConfigured && supabase) {
    const { data: files, error } = await supabase.storage
      .from(META_BUCKET)
      .list(CHAT_LOGS_PREFIX, {
        limit: MAX_CONVERSATIONS_RETURNED,
        sortBy: { column: 'updated_at', order: 'desc' },
      });

    if (error) {
      throw new Error(`Could not list chat logs: ${error.message}`);
    }

    const validFiles = (files || [])
      .filter((f) => f.name && f.name.endsWith('.json') && isValidChatSessionId(f.name.slice(0, -5)))
      .slice(0, MAX_CONVERSATIONS_RETURNED);

    const results: ChatConversationLog[] = [];
    // Download in small parallel batches to stay fast without overwhelming storage
    const BATCH_SIZE = 10;
    for (let i = 0; i < validFiles.length; i += BATCH_SIZE) {
      const batch = validFiles.slice(i, i + BATCH_SIZE);
      const loaded = await Promise.all(
        batch.map((file) => readConversationFromSupabase(file.name.slice(0, -5)))
      );
      for (const rec of loaded) {
        if (rec && !isExpired(rec.updated_at, now) && rec.messages.length > 0) {
          results.push(rec);
        }
      }
    }

    results.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    return results;
  }

  // Local SQLite fallback
  const cutoffMs = now - CHAT_LOG_TTL_MS;
  const rows = db
    .prepare(
      `SELECT id, visitor_type, user_name, user_email, user_role, lang, message_count, last_message, created_at, updated_at, updated_at_ms
       FROM chatbot_conversations
       WHERE updated_at_ms >= ?
       ORDER BY updated_at_ms DESC
       LIMIT ?`
    )
    .all(cutoffMs, MAX_CONVERSATIONS_RETURNED) as Array<Record<string, unknown>>;

  const msgStmt = db.prepare(
    `SELECT id, role, content, created_at FROM chatbot_messages WHERE conversation_id = ? ORDER BY created_at ASC`
  );

  const out: ChatConversationLog[] = [];
  for (const row of rows) {
    const msgs = msgStmt.all(String(row.id)) as ChatLogMessage[];
    const rec = normalizeRecord({ ...row, messages: msgs });
    if (rec && rec.messages.length > 0) {
      out.push(rec);
    }
  }
  return out;
}

export async function deleteChatConversation(id: string): Promise<boolean> {
  if (!isValidChatSessionId(id)) return false;
  const safeId = id.trim();
  memoryCache.delete(safeId);

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.storage
      .from(META_BUCKET)
      .remove([getStoragePath(safeId)]);
    if (error) return false;
    return Array.isArray(data) && data.length > 0;
  }

  const info = db.prepare('DELETE FROM chatbot_conversations WHERE id = ?').run(safeId) as {
    changes?: number;
  };
  return Number(info?.changes || 0) > 0;
}

export async function clearAllChatConversations(): Promise<number> {
  memoryCache.clear();

  if (isSupabaseConfigured && supabase) {
    const { data: files, error } = await supabase.storage
      .from(META_BUCKET)
      .list(CHAT_LOGS_PREFIX, { limit: 500 });
    if (error || !files || files.length === 0) return 0;
    const paths = files
      .filter((f) => f.name && f.name.endsWith('.json') && isValidChatSessionId(f.name.slice(0, -5)))
      .map((f) => `${CHAT_LOGS_PREFIX}/${f.name}`);
    if (paths.length === 0) return 0;
    await supabase.storage.from(META_BUCKET).remove(paths);
    return paths.length;
  }

  const info = db.prepare('DELETE FROM chatbot_conversations').run() as { changes?: number };
  return Number(info?.changes || 0);
}

export function startChatLogAutoCleanup(): void {
  if (cleanupTimer) return;
  // Purge expired logs shortly after boot and every hour thereafter
  const bootTimer = setTimeout(() => {
    void purgeExpiredChatLogs(true);
  }, 15_000);
  if (typeof bootTimer.unref === 'function') bootTimer.unref();

  cleanupTimer = setInterval(() => {
    void purgeExpiredChatLogs(true);
  }, CLEANUP_INTERVAL_MS);
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();
}
