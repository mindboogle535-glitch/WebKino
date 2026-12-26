import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { MessageCircle, MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, apiRequest } from '../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isError?: boolean;
}

const MAX_INPUT_CHARS = 1000;
const CHAT_SESSION_KEY = 'webkino_chat_session_id';

function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `chat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function getOrCreateSessionId(): string {
  try {
    const existing = window.localStorage.getItem(CHAT_SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = generateSessionId();
    window.localStorage.setItem(CHAT_SESSION_KEY, created);
    return created;
  } catch {
    return generateSessionId();
  }
}

function saveSessionId(id: string) {
  try {
    window.localStorage.setItem(CHAT_SESSION_KEY, id);
  } catch {
    // ignore storage errors
  }
}

const QUICK_PROMPTS = {
  bn: [
    'এক খরচে কী কী পাওয়া যায়?',
    'ম্যানেজমেন্ট সিস্টেম সম্পর্কে বলুন',
    'টেমপ্লেট ও দাম কত?',
    'ডোমেইন, হোস্টিং ও ডেলিভারি সময়?',
  ],
  en: [
    'What is included in one price?',
    'Tell me about Management Systems',
    'Templates & pricing?',
    'Domain, hosting & delivery time?',
  ],
} as const;

function renderTextWithBold(segment: string, keyPrefix: string) {
  const parts = segment.split(/(\*\*[^*\n]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${i}`}>{part}</span>;
  });
}

function renderSafeMessageText(text: string) {
  const urlPattern = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/g;
  const parts = text.split(urlPattern);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      const trailingPunct = /[.,;:!?)]+$/.exec(part)?.[0] || '';
      const cleanUrl = trailingPunct ? part.slice(0, -trailingPunct.length) : part;
      let isSafe = false;
      try {
        const parsed = new URL(cleanUrl);
        isSafe = parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        isSafe = false;
      }
      if (isSafe) {
        return (
          <span key={idx}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-medium break-all text-[#D94E00] dark:text-[#FF9A62] hover:opacity-80"
            >
              {cleanUrl}
            </a>
            {trailingPunct}
          </span>
        );
      }
    }
    return <span key={idx}>{renderTextWithBold(part, String(idx))}</span>;
  });
}

function getWelcomeMessage(_lang: 'en' | 'bn'): ChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    content:
      'হ্যালো! WebKino-তে স্বাগতম। কী ধরনের ওয়েবসাইট বা সিস্টেম খুঁজছেন, বলুন—আমি বাংলায় সাহায্য করছি!',
  };
}

export function ChatbotWidget() {
  const { lang, config } = useApp();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [getWelcomeMessage(lang)]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string>(() => getOrCreateSessionId());
  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const whatsappNumber = config?.supportWhatsapp || '8801700000000';
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    lang === 'bn'
      ? 'হ্যালো WebKino টিম, আমি ওয়েবসাইট সার্ভিস সম্পর্কে জানতে চাই।'
      : 'Hello WebKino team, I would like to know more about your website services.'
  )}`;

  // Keep welcome message synced with language when user hasn't started chatting yet
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [getWelcomeMessage(lang)];
      }
      return prev;
    });
  }, [lang]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [open, messages.length, loading]);

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed.slice(0, MAX_INPUT_CHARS),
    };

    const historyToSend = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const data = await apiRequest<{ reply: string; sessionId?: string }>('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: userMsg.content,
          history: historyToSend,
          lang,
          sessionId,
        }),
      });
      if (data.sessionId && data.sessionId !== sessionId) {
        setSessionId(data.sessionId);
        saveSessionId(data.sessionId);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: data.reply,
        },
      ]);
    } catch (err) {
      const errorText =
        err instanceof ApiError
          ? err.message
          : lang === 'bn'
            ? 'এই মুহূর্তে উত্তর পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন অথবা WhatsApp-এ যোগাযোগ করুন।'
            : 'Unable to reach the assistant right now. Please try again or chat on WhatsApp.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: errorText,
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  }

  function handleReset() {
    const freshId = generateSessionId();
    setSessionId(freshId);
    saveSessionId(freshId);
    setMessages([getWelcomeMessage(lang)]);
    setInput('');
    inputRef.current?.focus();
  }

  const showQuickPrompts = messages.length === 1 && !loading;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end gap-3 print:hidden">
      {open && (
        <section
          role="dialog"
          aria-label={lang === 'bn' ? 'WebKino AI চ্যাটবট' : 'WebKino AI Assistant'}
          className="w-[calc(100vw-2rem)] sm:w-[380px] h-[520px] max-h-[calc(100vh-6rem)] flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] shadow-2xl"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#231F6B] text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#F25C05] flex items-center justify-center shrink-0 shadow-inner">
                <MessageSquare className="w-5 h-5 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">
                  WebKino Assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title={lang === 'bn' ? 'নতুন চ্যাট' : 'Reset chat'}
                aria-label={lang === 'bn' ? 'নতুন চ্যাট' : 'Reset chat'}
                className="p-1.5 rounded-lg text-indigo-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title={lang === 'bn' ? 'বন্ধ করুন' : 'Close chat'}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close chat'}
                className="p-1.5 rounded-lg text-indigo-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#F7F7FC] dark:bg-[#0E0D26]">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line break-words ${
                      isUser
                        ? 'bg-[#231F6B] text-white rounded-br-sm dark:bg-[#F25C05]'
                        : msg.isError
                          ? 'bg-red-50 text-red-800 border border-red-200 rounded-bl-sm dark:bg-red-950/40 dark:text-red-200 dark:border-red-900/60'
                          : 'bg-white text-[#1A1845] border border-[#231F6B]/10 rounded-bl-sm dark:bg-[#16143A] dark:text-slate-100 dark:border-[#34306E]'
                    }`}
                  >
                    {renderSafeMessageText(msg.content)}
                  </div>
                  {msg.isError && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#D94E00] dark:text-[#FF9A62] hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      {lang === 'bn' ? 'WhatsApp-এ কথা বলুন' : 'Chat on WhatsApp'}
                    </a>
                  )}
                </div>
              );
            })}

            {showQuickPrompts && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS[lang].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="text-left text-xs font-medium px-3 py-1.5 rounded-full bg-white dark:bg-[#16143A] text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/15 dark:border-[#3B3678] hover:border-[#F25C05] hover:text-[#D94E00] dark:hover:text-[#FF9A62] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm px-4 py-3 bg-white dark:bg-[#16143A] border border-[#231F6B]/10 dark:border-[#34306E] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#231F6B]/50 dark:bg-indigo-200/60 animate-pulse" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#231F6B]/50 dark:bg-indigo-200/60 animate-pulse [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#231F6B]/50 dark:bg-indigo-200/60 animate-pulse [animation-delay:300ms]" />
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Input & subtle footer */}
          <form
            onSubmit={handleSubmit}
            className="p-3 bg-white dark:bg-[#16143A] border-t border-[#231F6B]/10 dark:border-[#2E2A64] shrink-0"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT_CHARS))}
                onKeyDown={handleKeyDown}
                rows={1}
                placeholder={
                  lang === 'bn'
                    ? 'আপনার প্রশ্ন লিখুন...'
                    : 'Type your question...'
                }
                aria-label={lang === 'bn' ? 'আপনার প্রশ্ন লিখুন' : 'Type your question'}
                className="flex-1 resize-none max-h-24 rounded-xl px-3.5 py-2.5 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] text-[#1A1845] dark:text-slate-100 placeholder:text-[#231F6B]/45 dark:placeholder:text-indigo-200/45 border border-[#231F6B]/15 dark:border-[#34306E] focus:outline-none focus:border-[#F25C05]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label={lang === 'bn' ? 'পাঠান' : 'Send message'}
                className="w-10 h-10 rounded-xl bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-45 disabled:hover:bg-[#F25C05] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60 px-0.5">
              <span>{lang === 'bn' ? 'সরাসরি সহায়তা প্রয়োজন?' : 'Need human help?'}</span>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#D94E00] dark:text-[#FF9A62] hover:underline"
              >
                <MessageCircle className="w-3 h-3" aria-hidden="true" />
                WhatsApp
              </a>
            </div>
          </form>
        </section>
      )}

      {/* Floating Chat Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        title={open ? 'চ্যাট বন্ধ করুন' : 'চ্যাট করুন'}
        aria-label={open ? 'চ্যাট বন্ধ করুন' : 'চ্যাট করুন'}
        className={`h-12 ${
          open ? 'w-12 rounded-full justify-center' : 'px-4 rounded-full gap-2'
        } bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] text-white shadow-xl flex items-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer border-2 border-white/25 dark:border-white/20 ring-4 ring-[#F25C05]/15 dark:ring-[#F25C05]/25`}
      >
        {open ? (
          <X className="w-5 h-5" aria-hidden="true" />
        ) : (
          <>
            <MessageSquare className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold whitespace-nowrap">চ্যাট করুন</span>
          </>
        )}
      </button>
    </div>
  );
}
