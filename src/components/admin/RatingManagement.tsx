import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Star, Trash2 } from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import type { AdminServiceRatingItem, Language, RatingsSummary } from '../../types';

interface RatingManagementProps {
  lang: Language;
  ratings: AdminServiceRatingItem[];
  summary: RatingsSummary;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onMutated: () => void;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

function formatDate(raw: string | null | undefined, lang: Language): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function RatingManagement({
  lang,
  ratings,
  summary,
  loading,
  onRefresh,
  onMutated,
}: RatingManagementProps) {
  const [search, setSearch] = useState('');
  const [starFilter, setStarFilter] = useState<'all' | '1' | '2' | '3' | '4' | '5'>('all');
  const [confirmDelete, setConfirmDelete] = useState<AdminServiceRatingItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmDelete(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmDelete]);

  const filteredRatings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ratings.filter((item) => {
      if (starFilter !== 'all' && String(item.rating) !== starFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.user_name.toLowerCase().includes(q) ||
        item.user_email.toLowerCase().includes(q) ||
        item.comment.toLowerCase().includes(q)
      );
    });
  }, [ratings, search, starFilter]);

  const handleRefreshClick = async () => {
    setRefreshing(true);
    setError('');
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    setDeletingId(target.id);
    setError('');
    setNotice('');
    try {
      await apiRequest<{ ok: boolean }>(`/api/admin/ratings/${target.id}`, {
        method: 'DELETE',
      });
      setNotice(
        lang === 'bn'
          ? `${target.user_name}-এর ${target.rating} স্টার রেটিং মুছে ফেলা হয়েছে।`
          : `Deleted ${target.rating}-star rating by ${target.user_name}.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(
          lang === 'bn' ? 'রেটিংটি মুছে ফেলা যায়নি।' : 'Could not delete rating.'
        );
      }
    } finally {
      setDeletingId(null);
    }
  };

  const fiveStarCount = summary.distribution['5'] || 0;

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
        <div className="space-y-1">
          <p className="text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            {lang === 'bn'
              ? 'কাস্টমারদের দেওয়া সকল সার্ভিস রেটিং দেখুন। মেইন অ্যাডমিন এবং সাব-অ্যাডমিন—উভয়েই যেকোনো রেটিং ডিলিট করতে পারবেন।'
              : 'Review all customer service ratings. Both Main Admin and Sub-Admins can delete ratings.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRefreshClick()}
          disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 bg-white dark:bg-[#16143A] border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          {lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
        </button>
      </div>

      {/* Stat strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E]">
          <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
            {lang === 'bn' ? 'গড় রেটিং' : 'Average Rating'}
          </p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#F25C05] flex items-center gap-1.5">
            {summary.total > 0 ? summary.average.toFixed(1) : '0.0'}
            <Star className="w-5 h-5 fill-[#F25C05] text-[#F25C05]" aria-hidden="true" />
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E]">
          <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
            {lang === 'bn' ? 'মোট রেটিং' : 'Total Reviews'}
          </p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#231F6B] dark:text-white">
            {summary.total}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E]">
          <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
            {lang === 'bn' ? '৫-স্টার রেটিং' : '5-Star Reviews'}
          </p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {fiveStarCount}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#231F6B]/45 dark:text-indigo-200/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'নাম, ইমেইল বা রিভিউ লিখে খুঁজুন...'
                : 'Search by customer name, email, or review...'
            }
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
          />
        </div>
        <select
          value={starFilter}
          onChange={(e) => setStarFilter(e.target.value as typeof starFilter)}
          aria-label={lang === 'bn' ? 'স্টার অনুযায়ী ফিল্টার' : 'Filter by stars'}
          className="px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05] sm:w-44"
        >
          <option value="all">{lang === 'bn' ? 'সব স্টার' : 'All ratings'}</option>
          <option value="5">5 ★</option>
          <option value="4">4 ★</option>
          <option value="3">3 ★</option>
          <option value="2">2 ★</option>
          <option value="1">1 ★</option>
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl bg-[#231F6B]/10 dark:bg-white/5 animate-pulse" />
      ) : filteredRatings.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl px-6 py-12 text-center space-y-2">
          <Star className="w-8 h-8 mx-auto text-[#231F6B]/30 dark:text-indigo-200/35" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#231F6B] dark:text-white">
            {ratings.length === 0
              ? lang === 'bn'
                ? 'এখনো কোনো রেটিং পাওয়া যায়নি'
                : 'No ratings submitted yet'
              : lang === 'bn'
                ? 'এই ফিল্টারে কোনো রেটিং পাওয়া যায়নি'
                : 'No ratings match your filter'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#231F6B]/12 dark:border-[#2E2A64] text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
              <tr>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'কাস্টমার' : 'Customer'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'রেটিং' : 'Rating'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'মতামত' : 'Review'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'তারিখ' : 'Date'}</th>
                <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'অ্যাকশন' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64]">
              {filteredRatings.map((item) => {
                const isDeleting = deletingId === item.id;
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[#231F6B]/[0.025] dark:hover:bg-white/[0.03] transition-colors align-top"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="text-sm font-semibold text-[#231F6B] dark:text-white">
                        {item.user_name}
                      </p>
                      <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/65">
                        {item.user_email || '—'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-0.5">
                          {STAR_VALUES.map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= item.rating
                                  ? 'fill-[#F25C05] text-[#F25C05]'
                                  : 'fill-transparent text-[#231F6B]/20 dark:text-indigo-200/25'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                        <span className="font-mono text-xs font-bold tabular-nums text-[#231F6B] dark:text-white">
                          {item.rating}/5
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[220px] max-w-md">
                      {item.comment ? (
                        <p className="text-xs leading-relaxed text-[#231F6B]/85 dark:text-indigo-100/85 break-words whitespace-pre-line">
                          {item.comment}
                        </p>
                      ) : (
                        <span className="text-xs italic text-[#231F6B]/45 dark:text-indigo-200/45">
                          {lang === 'bn' ? 'কোনো মন্তব্য নেই' : 'No comment'}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#231F6B]/65 dark:text-indigo-200/65">
                      {formatDate(item.updated_at, lang)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDelete(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {lang === 'bn' ? 'ডিলিট' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete confirmation modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold text-[#231F6B] dark:text-white">
              {lang === 'bn' ? 'রেটিংটি মুছে ফেলবেন?' : 'Delete Rating?'}
            </h2>
            <p className="text-xs text-[#231F6B]/75 dark:text-indigo-100/75 leading-relaxed">
              {lang === 'bn'
                ? `${confirmDelete.user_name}-এর দেওয়া ${confirmDelete.rating} স্টার রেটিং স্থায়ীভাবে মুছে ফেলা হবে।`
                : `The ${confirmDelete.rating}-star rating by ${confirmDelete.user_name} will be permanently deleted.`}
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/5 rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                {lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
