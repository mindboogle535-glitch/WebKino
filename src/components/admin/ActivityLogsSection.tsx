import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogIn,
  Pencil,
  PlusCircle,
  Power,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { ActivityAction, ActivityLogItem, Language, SubAdminItem } from '../../types';

interface ActivityLogsSectionProps {
  lang: Language;
  subAdmins: SubAdminItem[];
  selectedSubAdminId: string;
  onSelectSubAdminId: (id: string) => void;
  refreshSignal: number;
}

const ACTION_OPTIONS: ActivityAction[] = [
  'template_created',
  'template_updated',
  'template_deleted',
  'order_approved',
  'order_rejected',
  'order_status_updated',
  'order_deleted',
  'coupon_created',
  'coupon_updated',
  'coupon_deleted',
  'rating_deleted',
  'sub_admin_login',
  'sub_admin_created',
  'sub_admin_updated',
  'sub_admin_password_changed',
  'sub_admin_status_changed',
  'sub_admin_deleted',
  'management_system_created',
  'management_system_updated',
  'management_system_deleted',
  'external_order_approved',
  'external_order_rejected',
  'external_order_deleted',
  'settings_updated',
];

function getActionMeta(action: ActivityAction, lang: Language) {
  switch (action) {
    case 'template_created':
      return {
        label: lang === 'bn' ? 'নতুন টেমপ্লেট যোগ' : 'Template Added',
        icon: PlusCircle,
        color: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'template_updated':
      return {
        label: lang === 'bn' ? 'টেমপ্লেট সম্পাদনা' : 'Template Edited',
        icon: Pencil,
        color: 'text-[#231F6B] dark:text-indigo-300',
      };
    case 'template_deleted':
      return {
        label: lang === 'bn' ? 'টেমপ্লেট ডিলিট' : 'Template Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'order_approved':
      return {
        label: lang === 'bn' ? 'অর্ডার অ্যাপ্রুভ' : 'Order Approved',
        icon: CheckCircle2,
        color: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'order_rejected':
      return {
        label: lang === 'bn' ? 'অর্ডার বাতিল' : 'Order Rejected',
        icon: XCircle,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'order_status_updated':
      return {
        label: lang === 'bn' ? 'অর্ডার স্ট্যাটাস আপডেট' : 'Order Status Updated',
        icon: Pencil,
        color: 'text-[#C44400] dark:text-[#FF8A4C]',
      };
    case 'order_deleted':
      return {
        label: lang === 'bn' ? 'অর্ডার ডিলিট' : 'Order Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'sub_admin_login':
      return {
        label: lang === 'bn' ? 'সাব-অ্যাডমিন লগইন' : 'Sub-Admin Login',
        icon: LogIn,
        color: 'text-slate-700 dark:text-slate-300',
      };
    case 'sub_admin_created':
      return {
        label: lang === 'bn' ? 'সাব-অ্যাডমিন তৈরি' : 'Sub-Admin Created',
        icon: UserPlus,
        color: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'sub_admin_updated':
      return {
        label: lang === 'bn' ? 'সাব-অ্যাডমিন সম্পাদনা' : 'Sub-Admin Updated',
        icon: Pencil,
        color: 'text-[#231F6B] dark:text-indigo-300',
      };
    case 'sub_admin_password_changed':
      return {
        label: lang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন' : 'Password Changed',
        icon: KeyRound,
        color: 'text-[#C44400] dark:text-[#FF8A4C]',
      };
    case 'sub_admin_status_changed':
      return {
        label: lang === 'bn' ? 'অ্যাকাউন্ট স্ট্যাটাস পরিবর্তন' : 'Account Status Changed',
        icon: Power,
        color: 'text-[#C44400] dark:text-[#FF8A4C]',
      };
    case 'sub_admin_deleted':
      return {
        label: lang === 'bn' ? 'সাব-অ্যাডমিন ডিলিট' : 'Sub-Admin Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'coupon_created':
      return {
        label: lang === 'bn' ? 'কুপন যোগ' : 'Coupon Added',
        icon: PlusCircle,
        color: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'coupon_updated':
      return {
        label: lang === 'bn' ? 'কুপন সম্পাদনা' : 'Coupon Updated',
        icon: Pencil,
        color: 'text-[#231F6B] dark:text-indigo-300',
      };
    case 'coupon_deleted':
      return {
        label: lang === 'bn' ? 'কুপন ডিলিট' : 'Coupon Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'rating_deleted':
      return {
        label: lang === 'bn' ? 'রেটিং ডিলিট' : 'Rating Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'management_system_created':
      return {
        label: lang === 'bn' ? 'ম্যানেজমেন্ট সিস্টেম যোগ' : 'System Added',
        icon: PlusCircle,
        color: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'management_system_updated':
      return {
        label: lang === 'bn' ? 'ম্যানেজমেন্ট সিস্টেম আপডেট' : 'System Updated',
        icon: Pencil,
        color: 'text-[#231F6B] dark:text-indigo-300',
      };
    case 'management_system_deleted':
      return {
        label: lang === 'bn' ? 'ম্যানেজমেন্ট সিস্টেম ডিলিট' : 'System Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'external_order_approved':
      return {
        label: lang === 'bn' ? 'সিস্টেম অর্ডার অ্যাপ্রুভ' : 'System Order Approved',
        icon: CheckCircle2,
        color: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'external_order_rejected':
      return {
        label: lang === 'bn' ? 'সিস্টেম অর্ডার বাতিল' : 'System Order Rejected',
        icon: XCircle,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'external_order_deleted':
      return {
        label: lang === 'bn' ? 'সিস্টেম অর্ডার ডিলিট' : 'System Order Deleted',
        icon: Trash2,
        color: 'text-red-700 dark:text-red-400',
      };
    case 'settings_updated':
      return {
        label: lang === 'bn' ? 'সেটিংস আপডেট' : 'Settings Updated',
        icon: Settings,
        color: 'text-[#231F6B] dark:text-indigo-300',
      };
    default:
      return {
        label: action,
        icon: Pencil,
        color: 'text-[#231F6B] dark:text-indigo-200',
      };
  }
}

const FIELD_LABELS: Record<string, { en: string; bn: string }> = {
  name: { en: 'Full Name', bn: 'পূর্ণ নাম' },
  user_id: { en: 'User ID', bn: 'ইউজার আইডি' },
  is_active: { en: 'Active', bn: 'সক্রিয়' },
  status: { en: 'Status', bn: 'স্ট্যাটাস' },
  admin_notes: { en: 'Admin Note', bn: 'অ্যাডমিন নোট' },
  license_key: { en: 'License Key', bn: 'লাইসেন্স কী' },
  slug: { en: 'Slug', bn: 'স্লাগ' },
  category: { en: 'Category', bn: 'ক্যাটাগরি' },
  name_en: { en: 'Name (EN)', bn: 'নাম (ইংরেজি)' },
  name_bn: { en: 'Name (BN)', bn: 'নাম (বাংলা)' },
  tagline_en: { en: 'Tagline (EN)', bn: 'ট্যাগলাইন (ইংরেজি)' },
  tagline_bn: { en: 'Tagline (BN)', bn: 'ট্যাগলাইন (বাংলা)' },
  description_en: { en: 'Description (EN)', bn: 'বিবরণ (ইংরেজি)' },
  description_bn: { en: 'Description (BN)', bn: 'বিবরণ (বাংলা)' },
  price_setup: { en: 'Package Price', bn: 'প্যাকেজ মূল্য' },
  price_code: { en: 'Code Price', bn: 'কোড মূল্য' },
  live_demo_url: { en: 'Live Demo URL', bn: 'লাইভ ডেমো লিংক' },
  github_repo: { en: 'GitHub Repo', bn: 'গিটহাব রিপো' },
  github_ref: { en: 'GitHub Branch', bn: 'গিটহাব ব্রাঞ্চ' },
  image_count: { en: 'Image Count', bn: 'ছবির সংখ্যা' },
  image_urls: { en: 'Images', bn: 'ছবিসমূহ' },
  tech_stack: { en: 'Tech Stack', bn: 'টেক স্ট্যাক' },
  features_en: { en: 'Features (EN)', bn: 'ফিচার (ইংরেজি)' },
  features_bn: { en: 'Features (BN)', bn: 'ফিচার (বাংলা)' },
  owner_name: { en: 'Owner Name', bn: 'মালিকের নাম' },
  owner_signature: { en: 'Owner Signature', bn: 'মালিকের স্বাক্ষর' },
  password: { en: 'Password', bn: 'পাসওয়ার্ড' },
  auth_provider: { en: 'Auth Method', bn: 'লগইন মাধ্যম' },
  code: { en: 'Coupon Code', bn: 'কুপন কোড' },
  discount_percent: { en: 'Discount (%)', bn: 'ডিসকাউন্ট (%)' },
  user_name: { en: 'Customer Name', bn: 'কাস্টমারের নাম' },
  rating: { en: 'Rating', bn: 'রেটিং' },
  comment: { en: 'Review Comment', bn: 'রিভিউ মন্তব্য' },
  support_whatsapp: { en: 'WhatsApp Number', bn: 'হোয়াটসঅ্যাপ নম্বর' },
  bkash_number: { en: 'bKash Number', bn: 'বিকাশ নম্বর' },
  nagad_number: { en: 'Nagad Number', bn: 'নগদ নম্বর' },
  destination_url: { en: 'Destination URL', bn: 'গন্তব্য লিংক' },
  display_order: { en: 'Display Order', bn: 'ডিসপ্লে অর্ডার' },
  ordered_count: { en: 'Reordered Count', bn: 'পুনর্বিন্যাস সংখ্যা' },
  api_key_prefix: { en: 'API Key Prefix', bn: 'API কী প্রিফিক্স' },
  callback_url: { en: 'Callback URL', bn: 'কলব্যাক লিংক' },
  callback_status: { en: 'Callback Status', bn: 'কলব্যাক স্ট্যাটাস' },
  external_order_id: { en: 'External Order ID', bn: 'এক্সটার্নাল অর্ডার আইডি' },
  management_system_name: { en: 'Source System', bn: 'সোর্স সিস্টেম' },
};

function formatFieldName(key: string, lang: Language): string {
  const entry = FIELD_LABELS[key];
  if (entry) return lang === 'bn' ? entry.bn : entry.en;
  return key.replace(/_/g, ' ');
}

function formatFieldValue(value: unknown, lang: Language): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') {
    return value ? (lang === 'bn' ? 'হ্যাঁ' : 'Yes') : lang === 'bn' ? 'না' : 'No';
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '—';
    return value.map((item) => String(item)).join(', ');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

function formatLogTimestamp(raw: string, lang: Language): string {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

const PAGE_SIZE = 50;

export function ActivityLogsSection({
  lang,
  subAdmins,
  selectedSubAdminId,
  onSelectSubAdminId,
  refreshSignal,
}: ActivityLogsSectionProps) {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [actorRole, setActorRole] = useState<'all' | 'sub_admin' | 'admin'>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmAction, setConfirmAction] = useState<
    { mode: 'older'; days: number } | { mode: 'all' } | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!confirmAction) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        setConfirmAction(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmAction, deleting]);

  const fetchLogs = useCallback(
    async (offset = 0, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        params.set('limit', String(PAGE_SIZE));
        params.set('offset', String(offset));
        if (selectedSubAdminId) {
          params.set('subAdminId', selectedSubAdminId);
        } else if (actorRole !== 'all') {
          params.set('actorRole', actorRole);
        }
        if (actionFilter !== 'all') {
          params.set('action', actionFilter);
        }
        if (debouncedSearch) {
          params.set('q', debouncedSearch);
        }

        const data = await apiRequest<{ logs: ActivityLogItem[]; total: number }>(
          `/api/admin/activity-logs?${params.toString()}`
        );
        setTotal(data.total);
        setLogs((prev) => (append ? [...prev, ...data.logs] : data.logs));
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
              ? 'অ্যাক্টিভিটি লগ লোড করা যায়নি।'
              : 'Could not load activity logs.'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedSubAdminId, actorRole, actionFilter, debouncedSearch, lang]
  );

  useEffect(() => {
    void fetchLogs(0, false);
  }, [fetchLogs, refreshSignal]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedSubAdmin = subAdmins.find((s) => s.id === selectedSubAdminId) || null;
  const hasActiveFilters = Boolean(
    selectedSubAdminId || actorRole !== 'all' || actionFilter !== 'all' || debouncedSearch
  );

  const handleDeleteSingle = async (log: ActivityLogItem) => {
    if (deleting || deletingId) return;
    setDeletingId(log.id);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/activity-logs/${encodeURIComponent(log.id)}`, {
        method: 'DELETE',
      });
      setLogs((prev) => prev.filter((item) => item.id !== log.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setExpandedIds((prev) => {
        if (!prev[log.id]) return prev;
        const next = { ...prev };
        delete next[log.id];
        return next;
      });
      setNotice(
        lang === 'bn'
          ? 'অ্যাক্টিভিটি লগটি ডাটাবেস থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।'
          : 'Activity log permanently deleted from the database.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'অ্যাক্টিভিটি লগ ডিলিট করা যায়নি।'
            : 'Could not delete activity log.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmAction) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      const params = new URLSearchParams();
      if (selectedSubAdminId) {
        params.set('subAdminId', selectedSubAdminId);
      }
      if (confirmAction.mode === 'older') {
        params.set('olderThanDays', String(confirmAction.days));
      }
      const qs = params.toString();
      const res = await apiRequest<{ ok: boolean; deletedCount: number }>(
        `/api/admin/activity-logs${qs ? `?${qs}` : ''}`,
        { method: 'DELETE' }
      );
      const count = Number(res.deletedCount || 0);
      setNotice(
        count > 0
          ? lang === 'bn'
            ? `${count}টি অ্যাক্টিভিটি লগ ডাটাবেস থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে।`
            : `Permanently deleted ${count} activity log(s) from the database.`
          : lang === 'bn'
            ? 'মুছে ফেলার মতো কোনো পুরোনো লগ পাওয়া যায়নি।'
            : 'No matching activity logs were found to delete.'
      );
      setConfirmAction(null);
      setExpandedIds({});
      await fetchLogs(0, false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'অ্যাক্টিভিটি লগ ডিলিট করা যায়নি।'
            : 'Could not delete activity logs.'
      );
      setConfirmAction(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-5 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#231F6B]/55 dark:text-indigo-200/60" aria-hidden="true" />
            {lang === 'bn'
              ? 'প্রতিটি কাজ স্বয়ংক্রিয়ভাবে লগ হয়। স্টোরেজ খালি রাখতে শুধু মেইন অ্যাডমিন ডাটাবেস থেকে লগ ডিলিট করতে পারবেন।'
              : 'Every action is logged automatically. Only the Main Admin can delete logs from the database to free storage.'}
          </p>
          <p className="text-xs font-mono tabular-nums text-[#231F6B]/60 dark:text-indigo-200/65">
            {selectedSubAdmin
              ? lang === 'bn'
                ? `${selectedSubAdmin.name} (@${selectedSubAdmin.user_id})-এর লগ: ${total}টি`
                : `Showing ${total} log(s) for ${selectedSubAdmin.name} (@${selectedSubAdmin.user_id})`
              : lang === 'bn'
                ? `মোট রেকর্ড: ${total}টি`
                : `Total entries: ${total}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            disabled={loading || deleting || total === 0}
            onClick={() => setConfirmAction({ mode: 'older', days: 30 })}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#C44400] dark:text-[#FF8A4C] bg-white dark:bg-[#16143A] border border-[#F25C05]/35 hover:bg-[#F25C05]/[0.06] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            {lang === 'bn' ? '৩০+ দিন আগেরগুলো মুছুন' : 'Delete 30d+'}
          </button>
          <button
            type="button"
            disabled={loading || deleting || total === 0}
            onClick={() => setConfirmAction({ mode: 'all' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 bg-white dark:bg-[#16143A] border border-red-300 dark:border-red-800/70 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            {selectedSubAdmin
              ? lang === 'bn'
                ? 'এই সাব-অ্যাডমিনের সব মুছুন'
                : 'Clear Selected'
              : lang === 'bn'
                ? 'সব ডিলিট'
                : 'Clear All'}
          </button>
          <button
            type="button"
            disabled={loading || deleting}
            onClick={() => {
              setNotice('');
              void fetchLogs(0, false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] hover:bg-[#231F6B]/[0.04] dark:hover:bg-white/[0.06] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search
            className="w-4 h-4 text-[#231F6B]/45 dark:text-indigo-200/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={lang === 'bn' ? 'নাম, আইডি, টেমপ্লেট বা অর্ডার...' : 'Search user, template, order...'}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
          />
        </div>

        <select
          aria-label={lang === 'bn' ? 'সাব-অ্যাডমিন ফিল্টার' : 'Filter by sub-admin'}
          value={selectedSubAdminId}
          onChange={(e) => onSelectSubAdminId(e.target.value)}
          className="px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
        >
          <option value="">{lang === 'bn' ? 'সব সাব-অ্যাডমিন' : 'All Sub-Admins'}</option>
          {subAdmins.map((sa) => (
            <option key={sa.id} value={sa.id}>
              {sa.name} (@{sa.user_id})
            </option>
          ))}
        </select>

        {!selectedSubAdminId && (
          <select
            aria-label={lang === 'bn' ? 'ভূমিকা ফিল্টার' : 'Filter by role'}
            value={actorRole}
            onChange={(e) => setActorRole(e.target.value as 'all' | 'sub_admin' | 'admin')}
            className="px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
          >
            <option value="all">{lang === 'bn' ? 'সব রোল' : 'All Roles'}</option>
            <option value="sub_admin">{lang === 'bn' ? 'শুধু সাব-অ্যাডমিন' : 'Sub-Admins Only'}</option>
            <option value="admin">{lang === 'bn' ? 'শুধু মেইন অ্যাডমিন' : 'Main Admin Only'}</option>
          </select>
        )}

        <select
          aria-label={lang === 'bn' ? 'অ্যাকশন ফিল্টার' : 'Filter by action'}
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
        >
          <option value="all">{lang === 'bn' ? 'সব অ্যাকশন' : 'All Actions'}</option>
          {ACTION_OPTIONS.map((act) => (
            <option key={act} value={act}>
              {getActionMeta(act, lang).label}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              onSelectSubAdminId('');
              setActorRole('all');
              setActionFilter('all');
              setSearchInput('');
            }}
            className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8A4C] hover:underline cursor-pointer whitespace-nowrap px-1"
          >
            {lang === 'bn' ? 'ফিল্টার মুছুন' : 'Clear filters'}
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
            className="text-emerald-700/70 hover:text-emerald-900 dark:text-emerald-300/70 dark:hover:text-emerald-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Logs table */}
      {loading ? (
        <div className="h-56 rounded-xl bg-[#231F6B]/10 dark:bg-white/5 animate-pulse" />
      ) : logs.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#231F6B] dark:text-white">
            {lang === 'bn' ? 'কোনো অ্যাক্টিভিটি লগ পাওয়া যায়নি' : 'No activity logs found'}
          </p>
          <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
            {hasActiveFilters
              ? lang === 'bn'
                ? 'ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।'
                : 'Try adjusting your filters.'
              : lang === 'bn'
                ? 'সাব-অ্যাডমিন বা অ্যাডমিন কোনো কাজ করলেই এখানে সময় ও বিস্তারিত তথ্য স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                : 'Actions performed by sub-admins or admins will appear here automatically.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#231F6B]/12 dark:border-[#2E2A64] text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
              <tr>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'তারিখ ও সময়' : 'Date & Time'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'ব্যবহারকারী' : 'Actor'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'অ্যাকশন' : 'Action'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'বিস্তারিত' : 'Target'}</th>
                <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'ডেটা' : 'Changes'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64]">
              {logs.map((log) => {
                const meta = getActionMeta(log.action, lang);
                const ActionIcon = meta.icon;
                const diffKeys = Array.from(
                  new Set([
                    ...Object.keys(log.previous_data || {}),
                    ...Object.keys(log.updated_data || {}),
                  ])
                );
                const hasDiff = diffKeys.length > 0;
                const expanded = Boolean(expandedIds[log.id]);

                return (
                  <Fragment key={log.id}>
                    <tr className="hover:bg-[#231F6B]/[0.025] dark:hover:bg-white/[0.03] transition-colors align-top">
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#231F6B]/70 dark:text-indigo-100/75 whitespace-nowrap">
                        {formatLogTimestamp(log.created_at, lang)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-xs sm:text-sm font-semibold text-[#231F6B] dark:text-white">
                          {log.actor_name}
                        </p>
                        <p className="mt-0.5 text-[11px] font-mono text-[#231F6B]/60 dark:text-indigo-200/65">
                          {log.actor_role === 'sub_admin'
                            ? `@${log.actor_user_id} · ${lang === 'bn' ? 'সাব-অ্যাডমিন' : 'Sub-Admin'}`
                            : lang === 'bn'
                              ? 'মেইন অ্যাডমিন'
                              : 'Main Admin'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.color}`}>
                          <ActionIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <p className="text-xs sm:text-sm font-medium text-[#231F6B] dark:text-white break-words">
                          {log.entity_label || '—'}
                        </p>
                        {log.summary && (
                          <p className="mt-0.5 text-[11px] text-[#231F6B]/60 dark:text-indigo-200/65 break-words">
                            {log.summary}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2.5">
                          {hasDiff ? (
                            <button
                              type="button"
                              onClick={() => toggleExpand(log.id)}
                              aria-expanded={expanded}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#231F6B] dark:text-[#FF8A4C] hover:underline cursor-pointer"
                            >
                              {expanded ? (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              {expanded
                                ? lang === 'bn'
                                  ? 'লুকান'
                                  : 'Hide'
                                : lang === 'bn'
                                  ? `দেখুন (${diffKeys.length})`
                                  : `View (${diffKeys.length})`}
                            </button>
                          ) : (
                            <span className="text-xs text-[#231F6B]/40 dark:text-indigo-200/40">—</span>
                          )}
                          <button
                            type="button"
                            disabled={deleting || deletingId !== null}
                            onClick={() => void handleDeleteSingle(log)}
                            title={lang === 'bn' ? 'এই লগ ডিলিট করুন' : 'Delete this log'}
                            aria-label={lang === 'bn' ? 'এই লগ ডিলিট করুন' : 'Delete this log'}
                            className="p-1.5 rounded-lg text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <Trash2
                              className={`w-3.5 h-3.5 ${deletingId === log.id ? 'animate-pulse text-red-600 dark:text-red-400' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {expanded && hasDiff && (
                      <tr className="bg-[#F7F7FC] dark:bg-[#0E0D26]/70">
                        <td colSpan={5} className="px-4 py-3.5">
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left border-collapse">
                              <thead>
                                <tr className="border-b border-[#231F6B]/12 dark:border-[#2E2A64] text-[#231F6B]/60 dark:text-indigo-200/65">
                                  <th className="py-1.5 pr-4 font-semibold w-44">
                                    {lang === 'bn' ? 'ফিল্ড' : 'Field'}
                                  </th>
                                  <th className="py-1.5 pr-4 font-semibold">
                                    {lang === 'bn' ? 'আগের ডেটা' : 'Previous Data'}
                                  </th>
                                  <th className="py-1.5 font-semibold">
                                    {lang === 'bn' ? 'আপডেটেড ডেটা' : 'Updated Data'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#231F6B]/8 dark:divide-[#2E2A64]/70">
                                {diffKeys.map((key) => {
                                  const prevVal = log.previous_data ? log.previous_data[key] : null;
                                  const nextVal = log.updated_data ? log.updated_data[key] : null;
                                  return (
                                    <tr key={key} className="align-top">
                                      <td className="py-2 pr-4 font-medium text-[#231F6B]/80 dark:text-indigo-100/80 whitespace-nowrap">
                                        {formatFieldName(key, lang)}
                                      </td>
                                      <td className="py-2 pr-4 font-mono text-[11px] text-red-700/90 dark:text-red-300/90 break-all">
                                        {formatFieldValue(prevVal, lang)}
                                      </td>
                                      <td className="py-2 font-mono text-[11px] text-emerald-800 dark:text-emerald-300 break-all">
                                        {formatFieldValue(nextVal, lang)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && logs.length < total && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void fetchLogs(logs.length, true)}
            className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] hover:bg-[#231F6B]/[0.04] dark:hover:bg-white/[0.06] rounded-lg cursor-pointer disabled:opacity-50"
          >
            {loadingMore
              ? lang === 'bn'
                ? 'লোড হচ্ছে...'
                : 'Loading...'
              : lang === 'bn'
                ? `আরও দেখুন (${total - logs.length}টি বাকি)`
                : `Load more (${total - logs.length} remaining)`}
          </button>
        </div>
      )}

      {/* Confirmation modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!deleting) setConfirmAction(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-2xl p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#231F6B] dark:text-white">
                  {confirmAction.mode === 'older'
                    ? lang === 'bn'
                      ? '৩০+ দিন আগের লগ ডিলিট করবেন?'
                      : 'Delete logs older than 30 days?'
                    : selectedSubAdmin
                      ? lang === 'bn'
                        ? `${selectedSubAdmin.name}-এর সব লগ ডিলিট করবেন?`
                        : `Delete all logs for ${selectedSubAdmin.name}?`
                      : lang === 'bn'
                        ? 'সব অ্যাক্টিভিটি লগ ডিলিট করবেন?'
                        : 'Delete all activity logs?'}
                </h3>
                <p className="text-xs leading-relaxed text-[#231F6B]/70 dark:text-indigo-200/75">
                  {lang === 'bn'
                    ? 'এগুলো ডাটাবেস থেকে স্থায়ীভাবে মুছে যাবে এবং পরে আর ফিরিয়ে আনা যাবে না। এতে ডাটাবেসের স্টোরেজ খালি হবে।'
                    : 'These records will be permanently removed from the database to free storage. This action cannot be undone.'}
                </p>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmAction(null)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="p-1 rounded-lg text-[#231F6B]/55 hover:text-[#231F6B] dark:text-indigo-200/60 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 bg-white dark:bg-[#16143A] border border-[#231F6B]/18 dark:border-[#34306E] hover:bg-[#231F6B]/[0.04] dark:hover:bg-white/[0.06] rounded-lg cursor-pointer disabled:opacity-50"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                {deleting
                  ? lang === 'bn'
                    ? 'ডিলিট হচ্ছে...'
                    : 'Deleting...'
                  : lang === 'bn'
                    ? 'স্থায়ীভাবে ডিলিট'
                    : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
