import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type {
  ExternalOrderItem,
  ExternalOrderStatus,
  Language,
  ManagementSystemItem,
} from '../../types';

interface ExternalOrdersSectionProps {
  lang: Language;
  isMainAdmin?: boolean;
  orders: ExternalOrderItem[];
  systems: ManagementSystemItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onMutated: () => void;
}

function formatDateTime(raw: string | null | undefined, lang: Language): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

function formatCurrency(amount: number, currency: string): string {
  const code = (currency || 'BDT').toUpperCase();
  if (code === 'BDT') {
    return `৳${new Intl.NumberFormat('en-US').format(amount)}`;
  }
  return `${code} ${new Intl.NumberFormat('en-US').format(amount)}`;
}

export function ExternalOrdersSection({
  lang,
  isMainAdmin = false,
  orders,
  systems,
  loading,
  onRefresh,
  onMutated,
}: ExternalOrdersSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ExternalOrderStatus>('all');
  const [systemFilter, setSystemFilter] = useState<string>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ExternalOrderItem | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (systemFilter !== 'all' && o.management_system_id !== systemFilter) return false;
      return true;
    });
  }, [orders, statusFilter, systemFilter]);

  const systemOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of systems) map.set(s.id, s.name);
    for (const o of orders) {
      if (!map.has(o.management_system_id)) {
        map.set(o.management_system_id, o.management_system_name);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [systems, orders]);

  const handleReview = async (order: ExternalOrderItem, status: 'approved' | 'rejected') => {
    setError('');
    setNotice('');
    setActingId(order.id);
    try {
      const adminNotes =
        noteDrafts[order.id] !== undefined ? noteDrafts[order.id] : order.admin_notes;
      const res = await apiRequest<{ order: ExternalOrderItem }>(
        `/api/admin/external-orders/${encodeURIComponent(order.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, admin_notes: adminNotes }),
        }
      );
      const cb = res.order.callback_status;
      if (status === 'approved') {
        setNotice(
          cb === 'sent'
            ? lang === 'bn'
              ? `অর্ডার #${order.external_order_id} অ্যাপ্রুভ করা হয়েছে এবং "${order.management_system_name}"-এ নোটিফিকেশন পাঠানো হয়েছে।`
              : `Order #${order.external_order_id} approved and webhook sent to "${order.management_system_name}".`
            : cb === 'failed'
              ? lang === 'bn'
                ? `অর্ডার অ্যাপ্রুভ হয়েছে, তবে কলব্যাক ওয়েবহুক ব্যর্থ হয়েছে: ${res.order.callback_last_error}`
                : `Order approved, but callback webhook failed: ${res.order.callback_last_error}`
              : lang === 'bn'
                ? `অর্ডার #${order.external_order_id} অ্যাপ্রুভ করা হয়েছে।`
                : `Order #${order.external_order_id} approved.`
        );
      } else {
        setNotice(
          lang === 'bn'
            ? `অর্ডার #${order.external_order_id} বাতিল করা হয়েছে।`
            : `Order #${order.external_order_id} rejected.`
        );
      }
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setActingId(null);
    }
  };

  const handleRetryCallback = async (order: ExternalOrderItem) => {
    setError('');
    setNotice('');
    setRetryingId(order.id);
    try {
      const res = await apiRequest<{ ok: boolean; error?: string }>(
        `/api/admin/external-orders/${encodeURIComponent(order.id)}/retry-callback`,
        { method: 'POST' }
      );
      if (res.ok) {
        setNotice(
          lang === 'bn'
            ? `ওয়েবহুক সফলভাবে "${order.management_system_name}"-এ পাঠানো হয়েছে।`
            : `Webhook delivered to "${order.management_system_name}".`
        );
      } else {
        setError(res.error || 'Webhook delivery failed.');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry webhook.');
    } finally {
      setRetryingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setError('');
    setNotice('');
    setDeletingId(confirmDelete.id);
    try {
      await apiRequest(`/api/admin/external-orders/${encodeURIComponent(confirmDelete.id)}`, {
        method: 'DELETE',
      });
      setNotice(
        lang === 'bn'
          ? `অর্ডার #${confirmDelete.external_order_id} ডিলিট করা হয়েছে।`
          : `Order #${confirmDelete.external_order_id} deleted.`
      );
      setConfirmDelete(null);
      await onRefresh();
      onMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete order.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={systemFilter}
            onChange={(e) => setSystemFilter(e.target.value)}
            aria-label="Filter by management system"
            className="h-9 px-3 rounded-lg text-xs font-medium bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-white"
          >
            <option value="all">
              {lang === 'bn' ? 'সব ম্যানেজমেন্ট সিস্টেম' : 'All Systems'}
            </option>
            {systemOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ExternalOrderStatus)}
            aria-label="Filter by status"
            className="h-9 px-3 rounded-lg text-xs font-medium bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-white"
          >
            <option value="all">{lang === 'bn' ? 'সব স্ট্যাটাস' : 'All Statuses'}</option>
            <option value="pending">{lang === 'bn' ? 'পেন্ডিং' : 'Pending'}</option>
            <option value="approved">{lang === 'bn' ? 'অ্যাপ্রুভড' : 'Approved'}</option>
            <option value="rejected">{lang === 'bn' ? 'বাতিল' : 'Rejected'}</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/15 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-200 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-44 rounded-xl bg-[#231F6B]/10 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#16143A] border border-dashed border-[#231F6B]/20 dark:border-[#34306E] rounded-xl p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[#231F6B]/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-[#F25C05]">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-[#231F6B] dark:text-white">
            {lang === 'bn'
              ? 'এখনো কোনো এক্সটার্নাল সিস্টেম অর্ডার আসেনি'
              : 'No external system orders yet'}
          </h3>
          <p className="mt-1.5 text-xs text-[#231F6B]/65 dark:text-indigo-200/70 max-w-md mx-auto">
            {isMainAdmin
              ? lang === 'bn'
                ? 'ম্যানেজমেন্ট সিস্টেম সেকশন থেকে API Key জেনারেট করে আপনার অন্য ওয়েবসাইটে বসান। সেখান থেকে অর্ডার এলে এখানে দেখাবে।'
                : 'Generate an API Key inside the Management Systems tab and connect it to your external systems. Incoming orders will appear right here.'
              : lang === 'bn'
                ? 'কানেক্ট করা ম্যানেজমেন্ট সিস্টেমগুলো থেকে আসা সব অর্ডার এখানে দেখাবে।'
                : 'Incoming orders from connected management systems will appear right here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const noteVal =
              noteDrafts[order.id] !== undefined ? noteDrafts[order.id] : order.admin_notes;
            const busy = actingId === order.id;

            return (
              <section
                key={order.id}
                className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFF3EC] text-[#D94E00] border border-[#F25C05]/25 dark:bg-[#F25C05]/15 dark:text-[#FF945C]">
                        <Layers className="w-3 h-3" />
                        {order.management_system_name}
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#231F6B] dark:text-white">
                        #{order.external_order_id}
                      </span>
                      <span className="text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                        {formatDateTime(order.created_at, lang)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-[#231F6B] dark:text-white">
                      {order.plan_name || (lang === 'bn' ? 'সিস্টেম অর্ডার' : 'System Order')} —{' '}
                      {order.customer_name}
                    </h3>

                    <div className="text-xs text-[#231F6B]/70 dark:text-indigo-200/75 flex flex-wrap gap-x-3 gap-y-1">
                      {order.customer_email && <span>{order.customer_email}</span>}
                      {order.customer_phone && <span className="font-mono">{order.customer_phone}</span>}
                      {order.payment_method && (
                        <span className="uppercase font-semibold">{order.payment_method}</span>
                      )}
                      {order.sender_number && (
                        <span className="font-mono">
                          {lang === 'bn' ? 'প্রেরক:' : 'From:'} {order.sender_number}
                        </span>
                      )}
                      {order.trx_id && <span className="font-mono">TrxID: {order.trx_id}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                        order.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : order.status === 'rejected'
                            ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {order.status === 'approved' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : order.status === 'rejected' ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {order.status === 'approved'
                        ? lang === 'bn'
                          ? 'অ্যাপ্রুভড'
                          : 'Approved'
                        : order.status === 'rejected'
                          ? lang === 'bn'
                            ? 'বাতিল'
                            : 'Rejected'
                          : lang === 'bn'
                            ? 'পেন্ডিং'
                            : 'Pending'}
                    </span>

                    <span className="font-mono text-base font-bold tabular-nums text-[#231F6B] dark:text-white">
                      {formatCurrency(order.amount, order.currency)}
                    </span>
                  </div>
                </div>

                {order.customer_notes && (
                  <p className="text-xs text-[#231F6B]/75 dark:text-indigo-100/80 bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/10 dark:border-[#2E2A64] rounded-lg px-3 py-2">
                    <span className="font-semibold">
                      {lang === 'bn' ? 'কাস্টমারের নোট:' : 'Customer Note:'}{' '}
                    </span>
                    {order.customer_notes}
                  </p>
                )}

                {/* Callback Webhook Delivery Status */}
                {order.status !== 'pending' && order.callback_status !== 'none' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#F7F7FC] dark:bg-[#0E0D26] rounded-lg px-3 py-2 border border-[#231F6B]/10 dark:border-[#2E2A64]">
                    <span className="text-[#231F6B]/75 dark:text-indigo-200/80">
                      {lang === 'bn' ? 'কলব্যাক ওয়েবহুক:' : 'Callback webhook:'}{' '}
                      <strong
                        className={
                          order.callback_status === 'sent'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : order.callback_status === 'failed'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-[#231F6B]/65 dark:text-indigo-200/65'
                        }
                      >
                        {order.callback_status === 'sent'
                          ? lang === 'bn'
                            ? 'পাঠানো হয়েছে'
                            : 'Sent'
                          : order.callback_status === 'failed'
                            ? lang === 'bn'
                              ? `ব্যর্থ (${order.callback_last_error})`
                              : `Failed (${order.callback_last_error})`
                            : lang === 'bn'
                              ? 'কলব্যাক URL সেট করা নেই (সিস্টেম নিজেই স্ট্যাটাস চেক করতে পারবে)'
                              : 'Skipped (no callback URL — system can poll status API)'}
                      </strong>
                    </span>

                    {order.callback_status === 'failed' && (
                      <button
                        type="button"
                        disabled={retryingId === order.id}
                        onClick={() => void handleRetryCallback(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#231F6B] text-white text-[11px] font-semibold hover:bg-[#191650] cursor-pointer disabled:opacity-50"
                      >
                        <Send className="w-3 h-3" />
                        {retryingId === order.id
                          ? lang === 'bn'
                            ? 'পাঠানো হচ্ছে...'
                            : 'Sending...'
                          : lang === 'bn'
                            ? 'আবার পাঠান'
                            : 'Retry'}
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-[#231F6B]/10 dark:border-[#2E2A64] flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={noteVal}
                    onChange={(e) =>
                      setNoteDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder={
                      lang === 'bn'
                        ? 'অ্যাডমিন নোট লিখুন (ঐচ্ছিক)...'
                        : 'Optional admin note...'
                    }
                    className="flex-1 h-9 px-3 rounded-lg text-xs bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E] text-[#1A1845] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]/50"
                  />

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy || order.status === 'approved'}
                      onClick={() => void handleReview(order, 'approved')}
                      className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {lang === 'bn' ? 'অ্যাপ্রুভ' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={busy || order.status === 'rejected'}
                      onClick={() => void handleReview(order, 'rejected')}
                      className="h-9 px-3.5 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {lang === 'bn' ? 'বাতিল' : 'Reject'}
                    </button>
                    {isMainAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDelete(order)}
                        title={lang === 'bn' ? 'ডিলিট' : 'Delete'}
                        className="h-9 w-9 rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {isMainAdmin && confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => !deletingId && setConfirmDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#231F6B] dark:text-white">
              {lang === 'bn' ? 'অর্ডার ডিলিট করবেন?' : 'Delete External Order?'}
            </h3>
            <p className="mt-2 text-sm text-[#231F6B]/75 dark:text-indigo-100/80">
              {lang === 'bn'
                ? `${confirmDelete.management_system_name} থেকে আসা অর্ডার #${confirmDelete.external_order_id} স্থায়ীভাবে ডিলিট হবে।`
                : `Order #${confirmDelete.external_order_id} from ${confirmDelete.management_system_name} will be permanently deleted.`}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => setConfirmDelete(null)}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#231F6B]/5 dark:hover:bg-white/10 cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => void handleConfirmDelete()}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deletingId
                  ? lang === 'bn'
                    ? 'ডিলিট হচ্ছে...'
                    : 'Deleting...'
                  : lang === 'bn'
                    ? 'ডিলিট'
                    : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
