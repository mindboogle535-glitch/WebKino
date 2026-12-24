import { FormEvent, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  Power,
  Tag,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import type { CouponItem, Language } from '../../types';

interface CouponManagementProps {
  lang: Language;
  coupons: CouponItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onMutated: () => void;
}

const COUPON_CODE_PATTERN = /^[A-Z0-9_-]{3,24}$/;

function formatDateShort(raw: string | null | undefined, lang: Language): string {
  if (!raw) return '—';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
  }).format(date);
}

function localizeCouponError(
  err: unknown,
  lang: Language,
  fallbackEn: string,
  fallbackBn: string
): string {
  if (err instanceof ApiError) {
    const msg = err.message.toLowerCase();
    if (msg.includes('already exists')) {
      return lang === 'bn'
        ? 'এই কুপন কোডটি ইতিমধ্যে রয়েছে। অন্য একটি কোড দিন।'
        : err.message;
    }
    if (msg.includes('coupon code must be')) {
      return lang === 'bn'
        ? 'কুপন কোড ৩–২৪ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, হাইফেন বা আন্ডারস্কোর; স্পেস নয়)।'
        : err.message;
    }
    if (msg.includes('discount percentage')) {
      return lang === 'bn'
        ? 'ডিসকাউন্ট ১ থেকে ১০০ এর মধ্যে পূর্ণ সংখ্যা হতে হবে।'
        : err.message;
    }
    return err.message;
  }
  return lang === 'bn' ? fallbackBn : fallbackEn;
}

export function CouponManagement({
  lang,
  coupons,
  loading,
  onRefresh,
  onMutated,
}: CouponManagementProps) {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add / Edit modal state
  const [showModal, setShowModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CouponItem | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [discountInput, setDiscountInput] = useState('10');
  const [isActiveInput, setIsActiveInput] = useState(true);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const anyModalOpen = Boolean(showModal || confirmDelete);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowModal(false);
        setEditingCoupon(null);
        setConfirmDelete(null);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [anyModalOpen]);

  const openAddModal = () => {
    setEditingCoupon(null);
    setCodeInput('');
    setDiscountInput('10');
    setIsActiveInput(true);
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (coupon: CouponItem) => {
    setEditingCoupon(coupon);
    setCodeInput(coupon.code);
    setDiscountInput(String(coupon.discount_percent));
    setIsActiveInput(coupon.is_active);
    setFormError('');
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingCoupon(null);
    setFormError('');
  };

  const handleCopy = (coupon: CouponItem) => {
    navigator.clipboard.writeText(coupon.code).catch(() => {});
    setCopiedId(coupon.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === coupon.id ? null : prev)), 1500);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    setError('');

    const normalizedCode = codeInput.trim().toUpperCase();
    const parsedDiscount = Number(discountInput);

    if (!COUPON_CODE_PATTERN.test(normalizedCode)) {
      setFormError(
        lang === 'bn'
          ? 'কুপন কোড ৩–২৪ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা, হাইফেন বা আন্ডারস্কোর; স্পেস নয়)।'
          : 'Coupon code must be 3–24 characters using letters, numbers, hyphens, or underscores (no spaces).'
      );
      return;
    }
    if (!Number.isInteger(parsedDiscount) || parsedDiscount < 1 || parsedDiscount > 100) {
      setFormError(
        lang === 'bn'
          ? 'ডিসকাউন্ট ১ থেকে ১০০ এর মধ্যে একটি পূর্ণ সংখ্যা দিন।'
          : 'Enter a whole number discount between 1 and 100.'
      );
      return;
    }

    setSaving(true);
    try {
      if (editingCoupon) {
        await apiRequest<{ coupon: CouponItem }>(`/api/admin/coupons/${editingCoupon.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            code: normalizedCode,
            discountPercent: parsedDiscount,
            isActive: isActiveInput,
          }),
        });
        setNotice(
          lang === 'bn'
            ? `"${normalizedCode}" কুপনটি সফলভাবে আপডেট হয়েছে।`
            : `Coupon "${normalizedCode}" updated.`
        );
      } else {
        await apiRequest<{ coupon: CouponItem }>('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify({
            code: normalizedCode,
            discountPercent: parsedDiscount,
            isActive: isActiveInput,
          }),
        });
        setNotice(
          lang === 'bn'
            ? `"${normalizedCode}" (${parsedDiscount}% ছাড়) কুপনটি যোগ হয়েছে।`
            : `Coupon "${normalizedCode}" (${parsedDiscount}% off) created.`
        );
      }
      closeModal();
      await onRefresh();
      onMutated();
    } catch (err) {
      setFormError(
        localizeCouponError(
          err,
          lang,
          'Could not save coupon code.',
          'কুপন কোড সংরক্ষণ করা যায়নি।'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon: CouponItem) => {
    setError('');
    setNotice('');
    setTogglingId(coupon.id);
    try {
      const nextActive = !coupon.is_active;
      await apiRequest<{ coupon: CouponItem }>(`/api/admin/coupons/${coupon.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setNotice(
        nextActive
          ? lang === 'bn'
            ? `"${coupon.code}" চালু করা হয়েছে।`
            : `"${coupon.code}" is now active.`
          : lang === 'bn'
            ? `"${coupon.code}" বন্ধ করা হয়েছে।`
            : `"${coupon.code}" has been paused.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(
        localizeCouponError(
          err,
          lang,
          'Could not update coupon status.',
          'কুপন স্ট্যাটাস পরিবর্তন করা যায়নি।'
        )
      );
    } finally {
      setTogglingId(null);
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
      await apiRequest<{ ok: boolean }>(`/api/admin/coupons/${target.id}`, {
        method: 'DELETE',
      });
      setNotice(
        lang === 'bn'
          ? `"${target.code}" কুপনটি মুছে ফেলা হয়েছে।`
          : `Coupon "${target.code}" deleted.`
      );
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(
        localizeCouponError(
          err,
          lang,
          'Could not delete coupon.',
          'কুপনটি মুছে ফেলা যায়নি।'
        )
      );
    } finally {
      setDeletingId(null);
    }
  };

  const activeCount = coupons.filter((c) => c.is_active).length;

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
        <div className="space-y-1">
          <p className="text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            {lang === 'bn'
              ? 'মেইন অ্যাডমিন এবং সাব-অ্যাডমিন—উভয়েই ডিসকাউন্ট কুপন কোড যোগ, সম্পাদনা ও নিয়ন্ত্রণ করতে পারবেন।'
              : 'Both Main Admin and Sub-Admins can create, edit, and manage percentage discount coupon codes.'}
          </p>
          <p className="text-xs font-mono tabular-nums text-[#231F6B]/60 dark:text-indigo-200/65">
            {lang === 'bn'
              ? `মোট কুপন: ${coupons.length} · সক্রিয়: ${activeCount}`
              : `Total coupons: ${coupons.length} · Active: ${activeCount}`}
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto shadow-xs"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {lang === 'bn' ? 'নতুন কুপন যোগ করুন' : 'Add Coupon'}
        </button>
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
      ) : coupons.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl px-6 py-12 text-center space-y-3">
          <Tag className="w-8 h-8 mx-auto text-[#231F6B]/35 dark:text-indigo-200/40" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-[#231F6B] dark:text-white">
              {lang === 'bn' ? 'এখনো কোনো কুপন কোড যোগ করা হয়নি' : 'No coupon codes yet'}
            </p>
            <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
              {lang === 'bn'
                ? 'কাস্টমারদের ডিসকাউন্ট দিতে উপরের বাটনে ক্লিক করে প্রথম কুপন কোড তৈরি করুন।'
                : 'Click "Add Coupon" above to create your first discount code for checkout.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {lang === 'bn' ? 'কুপন তৈরি করুন' : 'Create Coupon'}
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-[#231F6B]/12 dark:border-[#2E2A64] text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
              <tr>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'কুপন কোড' : 'Code'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'ডিসকাউন্ট' : 'Discount'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'ব্যবহার' : 'Used'}</th>
                <th className="py-3 px-4 font-semibold">{lang === 'bn' ? 'তৈরি করেছেন' : 'Created By'}</th>
                <th className="py-3 px-4 font-semibold text-right">{lang === 'bn' ? 'অ্যাকশন' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#231F6B]/10 dark:divide-[#2E2A64]">
              {coupons.map((coupon) => {
                const isCopied = copiedId === coupon.id;
                const isBusy = togglingId === coupon.id || deletingId === coupon.id;
                return (
                  <tr
                    key={coupon.id}
                    className="hover:bg-[#231F6B]/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-mono text-sm font-bold tracking-wide text-[#231F6B] dark:text-white bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E] rounded-md px-2.5 py-1">
                          {coupon.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(coupon)}
                          className="p-1.5 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#F25C05] rounded cursor-pointer"
                          title={lang === 'bn' ? 'কোড কপি করুন' : 'Copy code'}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono text-sm font-bold tabular-nums text-[#F25C05]">
                        {coupon.discount_percent}%
                      </span>
                      <span className="ml-1 text-xs text-[#231F6B]/60 dark:text-indigo-200/65">
                        {lang === 'bn' ? 'ছাড়' : 'off'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {coupon.is_active ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {lang === 'bn' ? 'সক্রিয়' : 'Active'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#231F6B]/55 dark:text-indigo-200/55">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          {lang === 'bn' ? 'বন্ধ' : 'Paused'}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs tabular-nums text-[#231F6B]/75 dark:text-indigo-100/75">
                      {coupon.usage_count}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="text-xs font-semibold text-[#231F6B] dark:text-white">
                        {coupon.created_by_name || '—'}
                      </p>
                      <p className="text-[11px] text-[#231F6B]/60 dark:text-indigo-200/65">
                        {coupon.created_by_role === 'sub_admin'
                          ? lang === 'bn'
                            ? 'সাব-অ্যাডমিন'
                            : 'Sub-Admin'
                          : lang === 'bn'
                            ? 'মেইন অ্যাডমিন'
                            : 'Main Admin'}{' '}
                        · {formatDateShort(coupon.created_at, lang)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleActive(coupon)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/18 dark:border-[#34306E] hover:bg-[#231F6B]/[0.04] dark:hover:bg-white/[0.06] rounded-md cursor-pointer disabled:opacity-50"
                          title={
                            coupon.is_active
                              ? lang === 'bn'
                                ? 'বন্ধ করুন'
                                : 'Pause coupon'
                              : lang === 'bn'
                                ? 'চালু করুন'
                                : 'Activate coupon'
                          }
                        >
                          <Power className="w-3.5 h-3.5" aria-hidden="true" />
                          {coupon.is_active
                            ? lang === 'bn'
                              ? 'বন্ধ'
                              : 'Pause'
                            : lang === 'bn'
                              ? 'চালু'
                              : 'Enable'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(coupon)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/18 dark:border-[#34306E] hover:bg-[#231F6B]/[0.04] dark:hover:bg-white/[0.06] rounded-md cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          {lang === 'bn' ? 'এডিট' : 'Edit'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDelete(coupon)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md cursor-pointer disabled:opacity-50"
                          title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#231F6B] dark:text-white">
                  {editingCoupon
                    ? lang === 'bn'
                      ? 'কুপন কোড সম্পাদনা করুন'
                      : 'Edit Coupon Code'
                    : lang === 'bn'
                      ? 'নতুন কুপন কোড যোগ করুন'
                      : 'Add New Coupon Code'}
                </h2>
                <p className="mt-1 text-xs text-[#231F6B]/65 dark:text-indigo-200/70">
                  {lang === 'bn'
                    ? 'কুপন কোড ও কত শতাংশ (%) ডিসকাউন্ট হবে তা নির্ধারণ করুন।'
                    : 'Set the coupon code and the percentage discount applied at checkout.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="p-1.5 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#231F6B] dark:hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'কুপন কোড' : 'Coupon Code'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={codeInput}
                  onChange={(e) =>
                    setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
                  }
                  placeholder={lang === 'bn' ? 'যেমন: EID20 বা WELCOME10' : 'e.g. EID20 or WELCOME10'}
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-semibold uppercase tracking-wide bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
                <p className="mt-1 text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                  {lang === 'bn'
                    ? '৩–২৪ অক্ষর (ইংরেজি অক্ষর, সংখ্যা, - বা _)'
                    : '3–24 characters (letters, numbers, - or _)'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {lang === 'bn' ? 'ডিসকাউন্ট (%)' : 'Discount Percentage (%)'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    required
                    min={1}
                    max={100}
                    step={1}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="10"
                    className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono font-semibold bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#F25C05] pointer-events-none">
                    %
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                  {lang === 'bn'
                    ? 'উদাহরণ: ৳১০,০০০ প্যাকেজে এই কুপনে ছাড় হবে'
                    : 'Example: on a ৳10,000 package, customer saves'}{' '}
                  <span className="font-mono font-semibold text-[#F25C05]">
                    ৳
                    {Math.round(
                      (10000 * Math.max(0, Math.min(100, Number(discountInput) || 0))) / 100
                    ).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}
                  </span>
                </p>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActiveInput}
                  onChange={(e) => setIsActiveInput(e.target.checked)}
                  className="w-4 h-4 accent-[#F25C05] rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-[#231F6B] dark:text-indigo-100">
                  {lang === 'bn'
                    ? 'কুপনটি এখনই সক্রিয় রাখুন'
                    : 'Keep this coupon active immediately'}
                </span>
              </label>

              {formError && (
                <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/5 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {saving
                    ? lang === 'bn'
                      ? 'সেভ হচ্ছে...'
                      : 'Saving...'
                    : editingCoupon
                      ? lang === 'bn'
                        ? 'আপডেট করুন'
                        : 'Save Changes'
                      : lang === 'bn'
                        ? 'কুপন যোগ করুন'
                        : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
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
              {lang === 'bn' ? 'কুপনটি মুছে ফেলবেন?' : 'Delete Coupon?'}
            </h2>
            <p className="text-xs text-[#231F6B]/75 dark:text-indigo-100/75 leading-relaxed">
              {lang === 'bn'
                ? `"${confirmDelete.code}" (${confirmDelete.discount_percent}% ছাড়) কুপনটি স্থায়ীভাবে মুছে যাবে। আগে সম্পন্ন হওয়া অর্ডারে এর কোনো প্রভাব পড়বে না।`
                : `Coupon "${confirmDelete.code}" (${confirmDelete.discount_percent}% off) will be permanently deleted. Existing orders will not be affected.`}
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
