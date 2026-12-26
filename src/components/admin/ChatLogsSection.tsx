import { useMemo, useState } from 'react';
import {
  Clock,
  MessageSquare,
  RefreshCw,
  Search,
  Trash2,
  User,
  UserCheck,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

export interface AdminChatLogMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface AdminChatConversationItem {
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
  messages: AdminChatLogMessage[];
}

interface ChatLogsSectionProps {
  lang: 'en' | 'bn';
  conversations: AdminChatConversationItem[];
  loading: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void> | void;
}

function formatDateTime(iso: string, lang: 'en' | 'bn'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatTimeRemaining(expiresAtIso: string, lang: 'en' | 'bn'): string {
  const diffMs = Date.parse(expiresAtIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return lang === 'bn' ? 'মেয়াদ শেষ' : 'Expiring';
  }
  const totalHours = Math.floor(diffMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (lang === 'bn') {
    if (days > 0) return `${days} দিন ${hours} ঘণ্টা বাকি`;
    if (hours > 0) return `${hours} ঘণ্টা বাকি`;
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    return `${mins} মিনিট বাকি`;
  }
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h left`;
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  return `${mins}m left`;
}

function renderMessageWithSafeLinks(text: string) {
  const urlPattern = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/g;
  const parts = text.split(urlPattern);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      const trailingPunct = /[.,;:!?)]+$/.exec(part)?.[0] || '';
      const cleanUrl = trailingPunct ? part.slice(0, -trailingPunct.length) : part;
      try {
        const parsed = new URL(cleanUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return (
            <span key={idx}>
              <a
                href={cleanUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline break-all text-[#D94E00] dark:text-[#FF9A62] hover:opacity-80"
              >
                {cleanUrl}
              </a>
              {trailingPunct}
            </span>
          );
        }
      } catch {
        // render as plain text
      }
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ChatLogsSection({
  lang,
  conversations,
  loading,
  canDelete,
  onRefresh,
}: ChatLogsSectionProps) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [deletingId, setDeletingId] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [actionError, setActionError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      if (conv.user_name.toLowerCase().includes(q)) return true;
      if (conv.user_email.toLowerCase().includes(q)) return true;
      if (conv.id.toLowerCase().includes(q)) return true;
      return conv.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [conversations, search]);

  const activeConversation = useMemo(() => {
    if (selectedId) {
      const match = filtered.find((c) => c.id === selectedId);
      if (match) return match;
    }
    return filtered[0] || null;
  }, [filtered, selectedId]);

  const handleDeleteOne = async (id: string) => {
    setActionError('');
    setDeletingId(id);
    try {
      await apiRequest(`/api/admin/chat-logs/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId('');
      if (selectedId === id) setSelectedId('');
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'চ্যাট মুছে ফেলা যায়নি।'
            : 'Could not delete conversation.'
      );
    } finally {
      setDeletingId('');
    }
  };

  const handleClearAll = async () => {
    setActionError('');
    setClearingAll(true);
    try {
      await apiRequest('/api/admin/chat-logs', { method: 'DELETE' });
      setConfirmClearAll(false);
      setSelectedId('');
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'সব চ্যাট মুছে ফেলা যায়নি।'
            : 'Could not clear chat logs.'
      );
    } finally {
      setClearingAll(false);
    }
  };

  const getVisitorLabel = (conv: AdminChatConversationItem) => {
    if (conv.visitor_type === 'user' && (conv.user_name || conv.user_email)) {
      return conv.user_name || conv.user_email;
    }
    const shortId = conv.id.slice(0, 6).toUpperCase();
    return lang === 'bn' ? `অতিথি (${shortId})` : `Guest (${shortId})`;
  };

  return (
    <div className="space-y-4">
      {/* Top Info & Toolbar */}
      <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#231F6B] dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#F25C05]" />
                {lang === 'bn' ? 'কাস্টমার ও AI চ্যাট হিস্ট্রি' : 'Customer & AI Chat History'}
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/70">
                <Clock className="w-3 h-3" />
                {lang === 'bn' ? '২ দিন পর অটো রিমুভ' : 'Auto-deletes after 2 days'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
              {lang === 'bn'
                ? 'সাইন-ইন করা বা সাইন-ইন ছাড়া (অতিথি) সবাই AI-এর সাথে যা চ্যাট করেছে এখানে দেখা যাবে। স্টোরেজ বাঁচাতে ৪৮ ঘণ্টা পর প্রতিটি চ্যাট স্বয়ংক্রিয়ভাবে মুছে যায়।'
                : 'View conversations from both guests and signed-in users. All logs are automatically deleted after 48 hours to save storage.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#231F6B]/15 dark:border-[#34306E] bg-[#F7F7FC] dark:bg-[#0E0D26] text-[#231F6B] dark:text-indigo-100 hover:border-[#F25C05] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
            </button>

            {canDelete && conversations.length > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {lang === 'bn' ? 'সব মুছুন' : 'Clear all'}
              </button>
            )}
            {canDelete && confirmClearAll && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={clearingAll}
                  onClick={() => void handleClearAll()}
                  className="px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {clearingAll
                    ? lang === 'bn'
                      ? 'মুছছে...'
                      : 'Clearing...'
                    : lang === 'bn'
                      ? 'নিশ্চিত করুন'
                      : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2.5 py-2 rounded-lg text-xs font-medium text-[#231F6B]/70 dark:text-indigo-200/70 hover:bg-[#F7F7FC] dark:hover:bg-[#0E0D26] cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#231F6B]/45 dark:text-indigo-200/50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'মেসেজ, নাম বা ইমেইল দিয়ে খুঁজুন...'
                : 'Search messages, name, or email...'
            }
            className="w-full pl-9 pr-3.5 py-2 rounded-lg text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-slate-100 placeholder:text-[#231F6B]/45 dark:placeholder:text-indigo-200/45 focus:outline-none focus:border-[#F25C05]"
          />
        </div>

        {actionError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-200">
            {actionError}
          </div>
        )}
      </div>

      {/* Empty / Loading */}
      {loading && conversations.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-10 text-center text-sm text-[#231F6B]/60 dark:text-indigo-200/65">
          {lang === 'bn' ? 'চ্যাট হিস্ট্রি লোড হচ্ছে...' : 'Loading chat history...'}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-10 text-center space-y-2">
          <MessageSquare className="w-8 h-8 mx-auto text-[#231F6B]/25 dark:text-indigo-200/30" />
          <p className="text-sm font-semibold text-[#231F6B] dark:text-white">
            {search
              ? lang === 'bn'
                ? 'খুঁজে পাওয়া যায়নি'
                : 'No matching chats found'
              : lang === 'bn'
                ? 'এখনো কোনো চ্যাট হিস্ট্রি নেই'
                : 'No chat conversations yet'}
          </p>
          <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/65">
            {lang === 'bn'
              ? 'কাস্টমাররা AI চ্যাটবটে মেসেজ করলে এখানে দেখা যাবে এবং ২ দিন পর স্বয়ংক্রিয়ভাবে মুছে যাবে।'
              : 'When visitors chat with the AI assistant, conversations will appear here and auto-delete after 2 days.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Conversation list */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl overflow-hidden divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64] max-h-[620px] overflow-y-auto">
            {filtered.map((conv) => {
              const isSelected = activeConversation?.id === conv.id;
              const isGuest = conv.visitor_type !== 'user';
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(conv.id);
                    setConfirmDeleteId('');
                  }}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#F25C05]/10 dark:bg-[#F25C05]/15 border-l-4 border-[#F25C05]'
                      : 'hover:bg-[#F7F7FC] dark:hover:bg-[#1E1B4B]/60 border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                          isGuest
                            ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            : 'bg-[#231F6B]/10 text-[#231F6B] dark:bg-indigo-900/60 dark:text-indigo-200'
                        }`}
                      >
                        {isGuest ? <User className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#231F6B] dark:text-white truncate">
                          {getVisitorLabel(conv)}
                        </p>
                        {conv.user_email && (
                          <p className="text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60 truncate">
                            {conv.user_email}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F7F7FC] dark:bg-[#0E0D26] text-[#231F6B]/75 dark:text-indigo-200/80 shrink-0">
                      {conv.message_count}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-[#231F6B]/70 dark:text-indigo-100/75 line-clamp-2">
                    {conv.last_message}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#231F6B]/50 dark:text-indigo-200/55">
                    <span>{formatDateTime(conv.updated_at, lang)}</span>
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                      <Clock className="w-3 h-3" />
                      {formatTimeRemaining(conv.expires_at, lang)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected conversation detail */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl overflow-hidden flex flex-col max-h-[620px]">
            {activeConversation && (
              <>
                <div className="px-4 py-3.5 border-b border-[#231F6B]/10 dark:border-[#2E2A64] flex items-center justify-between gap-3 shrink-0 bg-[#F7F7FC]/70 dark:bg-[#0E0D26]/60">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#231F6B] dark:text-white truncate">
                        {getVisitorLabel(activeConversation)}
                      </p>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          activeConversation.visitor_type === 'user'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {activeConversation.visitor_type === 'user'
                          ? lang === 'bn'
                            ? 'সাইন-ইন ইউজার'
                            : 'Signed-in'
                          : lang === 'bn'
                            ? 'অতিথি (লগইন ছাড়া)'
                            : 'Guest'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#231F6B]/60 dark:text-indigo-200/65 mt-0.5">
                      {activeConversation.user_email ? `${activeConversation.user_email} • ` : ''}
                      {formatDateTime(activeConversation.created_at, lang)} •{' '}
                      {formatTimeRemaining(activeConversation.expires_at, lang)}
                    </p>
                  </div>

                  {canDelete &&
                    (confirmDeleteId === activeConversation.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={deletingId === activeConversation.id}
                          onClick={() => void handleDeleteOne(activeConversation.id)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === activeConversation.id
                            ? lang === 'bn'
                              ? 'মুছছে...'
                              : 'Deleting...'
                            : lang === 'bn'
                              ? 'মুছে ফেলুন'
                              : 'Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId('')}
                          className="px-2 py-1.5 rounded-lg text-xs text-[#231F6B]/70 dark:text-indigo-200/70 hover:bg-white dark:hover:bg-[#16143A] cursor-pointer"
                        >
                          {lang === 'bn' ? 'না' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeConversation.id)}
                        title={lang === 'bn' ? 'এই চ্যাটটি মুছুন' : 'Delete conversation'}
                        aria-label={lang === 'bn' ? 'এই চ্যাটটি মুছুন' : 'Delete conversation'}
                        className="p-2 rounded-lg text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ))}
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F7FC] dark:bg-[#0E0D26]">
                  {activeConversation.messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <span className="text-[10px] font-medium text-[#231F6B]/50 dark:text-indigo-200/55 mb-1 px-1">
                          {isUser
                            ? lang === 'bn'
                              ? 'কাস্টমার'
                              : 'Customer'
                            : 'WebKino AI'}{' '}
                          • {formatDateTime(msg.created_at, lang)}
                        </span>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line break-words ${
                            isUser
                              ? 'bg-[#231F6B] text-white rounded-br-sm dark:bg-[#F25C05]'
                              : 'bg-white text-[#1A1845] border border-[#231F6B]/10 rounded-bl-sm dark:bg-[#16143A] dark:text-slate-100 dark:border-[#34306E]'
                          }`}
                        >
                          {renderMessageWithSafeLinks(msg.content)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
