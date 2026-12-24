import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Check, Copy, Download, ExternalLink, MessageCircle, ShieldCheck, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatBDT, getDashboardPath, resolveApiUrl } from '../lib/api';
import type { OrderRecord, OrderStatus } from '../types';
import { StatusText } from '../components/StatusText';
import { LicenseCertificateModal } from '../components/LicenseCertificateModal';

const APPROVED_SET = new Set<OrderStatus>(['verified', 'delivered', 'in_progress', 'live']);

export function DashboardPage() {
  const { lang, t, user, authLoading, config } = useApp();
  const [tab, setTab] = useState<'orders' | 'support'>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [copiedKeyId, setCopiedKeyId] = useState<number | null>(null);
  const [certOrder, setCertOrder] = useState<OrderRecord | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [setupDrafts, setSetupDrafts] = useState<
    Record<number, { storeName: string; logoUrl: string; domainInfo: string; contactInfo: string }>
  >({});
  const [savingSetupId, setSavingSetupId] = useState<number | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    if (!user || user.role !== 'customer') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const ordData = await apiRequest<{ orders: OrderRecord[] }>('/api/orders');
      setOrders(ordData.orders);
      const drafts: Record<
        number,
        { storeName: string; logoUrl: string; domainInfo: string; contactInfo: string }
      > = {};
      for (const o of ordData.orders) {
        drafts[o.id] = {
          storeName: o.setup_store_name || '',
          logoUrl: o.setup_logo_url || '',
          domainInfo: o.setup_domain_info || '',
          contactInfo: o.setup_contact_info || '',
        };
      }
      setSetupDrafts(drafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) loadData();
  }, [authLoading, loadData]);

  if (!authLoading && user && user.role !== 'customer') {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  const handleDownload = async (order: OrderRecord) => {
    setError('');
    setNotice('');
    setDownloadingId(order.id);
    try {
      const res = await fetch(resolveApiUrl(`/api/download/${order.id}`), {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) {
        let msg = `Download failed (${res.status})`;
        try {
          const data = await res.json();
          if (data?.error) msg = data.error;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `webkino-${order.template_slug}-${order.order_code}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleLogoUpload = async (orderId: number, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setError('Logo image must be smaller than 1.5 MB.');
      return;
    }
    setUploadingId(orderId);
    setError('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ url: string }>('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      setSetupDrafts((prev) => ({
        ...prev,
        [orderId]: { ...prev[orderId], logoUrl: res.url },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleSaveSetup = async (orderId: number, e: FormEvent) => {
    e.preventDefault();
    const draft = setupDrafts[orderId];
    if (!draft) return;
    setSavingSetupId(orderId);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/orders/${orderId}/setup`, {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      setNotice(t.dashboard.setupSaved);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save setup details.');
    } finally {
      setSavingSetupId(null);
    }
  };

  const whatsappDigits = (config?.supportWhatsapp || '').replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${whatsappDigits || '8801700000000'}?text=${encodeURIComponent(
    `Hello WebKino Support, I am ${user?.name || 'a customer'}${user?.email ? ` (${user.email})` : ''} reaching out from my dashboard for support.`
  )}`;

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16">
        <div className="h-64 rounded-xl bg-[#231F6B]/10 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-8">
          <h1 className="text-xl font-bold text-[#231F6B] dark:text-white">
            {t.dashboard.heading}
          </h1>
          <p className="mt-2 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            {t.checkout.loginRequiredDesc}
          </p>
          <Link
            to="/login?next=/dashboard"
            className="mt-6 inline-block px-5 py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg"
          >
            {t.nav.signIn}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
            {t.dashboard.heading}
          </h1>
          <p className="mt-1 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            {user.name} · {user.email}
          </p>
        </div>

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40 whitespace-nowrap self-start sm:self-auto"
        >
          <MessageCircle className="w-4 h-4" />
          {t.dashboard.whatsappSupport}
        </a>
      </div>

      <div className="mt-6 flex items-center gap-6 border-b border-[#231F6B]/12 dark:border-[#2E2A64]">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'orders'
              ? 'border-[#F25C05] text-[#231F6B] dark:text-white'
              : 'border-transparent text-[#231F6B]/60 dark:text-indigo-200/70 hover:text-[#231F6B] dark:hover:text-white'
          }`}
        >
          {t.dashboard.tabs.orders} ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('support')}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
            tab === 'support'
              ? 'border-[#F25C05] text-[#231F6B] dark:text-white'
              : 'border-transparent text-[#231F6B]/60 dark:text-indigo-200/70 hover:text-[#231F6B] dark:hover:text-white'
          }`}
        >
          {t.dashboard.tabs.support}
        </button>
      </div>

      {notice && (
        <div className="mt-6 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-6 p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {tab === 'support' ? (
        <section className="mt-8 max-w-2xl bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-2xl p-7 sm:p-10">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600/10 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <MessageCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-xl sm:text-2xl font-bold tracking-tight text-[#231F6B] dark:text-white">
            {lang === 'bn'
              ? 'যেকোনো সাপোর্টের জন্য WhatsApp-এ মেসেজ দিন'
              : 'Need Support? Message Us on WhatsApp'}
          </h2>
          <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#231F6B]/75 dark:text-indigo-100/80 max-w-xl">
            {lang === 'bn'
              ? 'যেকোনো ধরনের সাপোর্ট পেতে আমাদের সরাসরি WhatsApp-এ মেসেজ দিন—সম্পূর্ণ বিনামূল্যে (Free of cost)। অর্ডার, ডাউনলোড বা ওয়েবসাইট সেটআপ নিয়ে যেকোনো সমস্যায় আমরা সাহায্য করতে প্রস্তুত।'
              : 'For any support—orders, downloads, setup, or questions—message us directly on WhatsApp, completely free of cost.'}
          </p>
          <p className="mt-4 text-xs text-[#231F6B]/65 dark:text-indigo-200/75 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{lang === 'bn' ? 'সম্পূর্ণ বিনামূল্যে সাপোর্ট' : 'Free of cost'}</span>
            {whatsappDigits && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">+{whatsappDigits}</span>
              </>
            )}
          </p>
          <div className="mt-6">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-full text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              {lang === 'bn' ? 'WhatsApp-এ মেসেজ দিন' : 'Message on WhatsApp'}
              <ExternalLink className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
            </a>
          </div>
        </section>
      ) : loading ? (
        <div className="mt-8 space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-xl bg-[#231F6B]/10 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {orders.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl">
              <p className="text-sm text-[#231F6B]/70 dark:text-indigo-100/75">{t.dashboard.noOrders}</p>
              <Link
                to="/#templates"
                className="mt-4 inline-block px-5 py-2.5 text-xs font-semibold text-white bg-[#F25C05] rounded-lg"
              >
                {t.dashboard.browseStore}
              </Link>
            </div>
          ) : (
            orders.map((order) => {
              const approved = APPROVED_SET.has(order.status);
              const steps = t.dashboard.trackerSteps;
              const currentStepIdx = steps.indexOf(order.status);
              const tplName = lang === 'bn' ? order.template_name_bn : order.template_name_en;
              const draft = setupDrafts[order.id] || {
                storeName: '',
                logoUrl: '',
                domainInfo: '',
                contactInfo: '',
              };

              return (
                <section
                  key={order.id}
                  className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-6 space-y-6"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono font-semibold text-[#231F6B] dark:text-white">
                          {order.order_code}
                        </span>
                        <span>·</span>
                        <span>
                          {order.package_type === 'setup'
                            ? t.catalog.withSetupLabel
                            : t.catalog.codeOnlyLabel}
                        </span>
                        <span>·</span>
                        <span className="uppercase">{order.payment_method}</span>
                        <span>·</span>
                        <span className="font-mono">{t.dashboard.trxId}: {order.trx_id}</span>
                      </div>
                      <h2 className="mt-1 text-lg font-semibold text-[#231F6B] dark:text-white">
                        {tplName}
                      </h2>
                    </div>

                    <div className="flex items-center gap-5 shrink-0">
                      <StatusText status={order.status} />
                      <div className="text-right">
                        <span className="font-mono text-base font-bold tabular-nums text-[#231F6B] dark:text-white">
                          {formatBDT(order.amount, lang)}
                        </span>
                        {order.coupon_code && (
                          <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                            {order.coupon_code} (-{order.discount_percent || 0}%)
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {order.status !== 'rejected' && (
                    <div className="overflow-x-auto pb-1">
                      <div className="min-w-[540px] grid grid-cols-5 gap-2">
                        {steps.map((step, idx) => {
                          const completed = currentStepIdx >= idx;
                          const isCurrent = currentStepIdx === idx;
                          return (
                            <div key={step} className="space-y-2">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  completed
                                    ? 'bg-[#F25C05]'
                                    : 'bg-[#231F6B]/12 dark:bg-[#2E2A64]'
                                }`}
                              />
                              <p
                                className={`text-[11px] font-medium ${
                                  isCurrent
                                    ? 'text-[#D94E00] dark:text-[#FF8A4C] font-semibold'
                                    : completed
                                    ? 'text-[#231F6B] dark:text-white'
                                    : 'text-[#231F6B]/45 dark:text-indigo-200/45'
                                }`}
                              >
                                {t.dashboard.statusLabels[step]}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {order.admin_notes && (
                    <div className="p-3.5 rounded-lg bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/12 dark:border-[#34306E] text-xs text-[#231F6B]/85 dark:text-indigo-100/85">
                      <span className="font-semibold text-[#231F6B] dark:text-white">
                        {t.dashboard.adminNote}:{' '}
                      </span>
                      {order.admin_notes}
                    </div>
                  )}

                  <div className="pt-4 border-t border-[#231F6B]/10 dark:border-[#2E2A64] flex flex-col md:flex-row md:items-center justify-between gap-4">
                    {approved && order.license_key ? (
                      <>
                        <div>
                          <p className="text-[11px] font-medium text-[#231F6B]/60 dark:text-indigo-200/70">
                            {t.dashboard.licenseKey}
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            <code className="font-mono text-sm font-semibold text-[#231F6B] dark:text-white">
                              {order.license_key}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(order.license_key || '').catch(() => {});
                                setCopiedKeyId(order.id);
                                setTimeout(() => setCopiedKeyId(null), 1500);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#231F6B] dark:text-indigo-100 border border-[#231F6B]/20 dark:border-[#34306E] rounded hover:bg-[#FFF3EC] dark:hover:bg-[#F25C05]/20 cursor-pointer"
                            >
                              {copiedKeyId === order.id ? (
                                <Check className="w-3 h-3 text-[#F25C05]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {copiedKeyId === order.id ? t.checkout.copied : t.dashboard.copyKey}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCertOrder(order)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded cursor-pointer whitespace-nowrap shadow-xs"
                              title={lang === 'bn' ? 'অফিসিয়াল লাইসেন্স সার্টিফিকেট (A4 Print/PDF)' : 'Official License Certificate (A4 Print/PDF)'}
                            >
                              <ShieldCheck className="w-3 h-3" />
                              {lang === 'bn' ? 'সার্টিফিকেট দেখুন' : 'Certificate'}
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <span className="text-xs text-[#231F6B]/65 dark:text-indigo-200/75 tabular-nums">
                            {t.dashboard.downloadsUsed}: {order.download_count} ·{' '}
                            {lang === 'bn' ? 'আনলিমিটেড' : 'Unlimited'}
                          </span>
                          <button
                            type="button"
                            disabled={downloadingId === order.id}
                            onClick={() => handleDownload(order)}
                            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingId === order.id
                              ? t.dashboard.downloading
                              : t.dashboard.downloadZip}
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70">
                        {t.dashboard.lockedHint}
                      </p>
                    )}
                  </div>

                  {order.package_type === 'setup' && (
                    <div className="pt-5 border-t border-[#231F6B]/10 dark:border-[#2E2A64] space-y-4">
                      {/* WhatsApp Fast Setup Suggestion Banner */}
                      <div className="p-4 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-emerald-600 text-white rounded-lg shrink-0 mt-0.5">
                            <MessageCircle className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="text-xs sm:text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                              {lang === 'bn'
                                ? 'দ্রুত স্টোর সেটআপের জন্য হোয়াটসঅ্যাপে যোগাযোগ করুন'
                                : 'Contact on WhatsApp for Fast Store Setup'}
                            </h4>
                            <p className="mt-0.5 text-xs text-emerald-800/85 dark:text-emerald-200/80 leading-relaxed">
                              {lang === 'bn'
                                ? `ডোমেন, হোস্টিং, লোগো বা যেকোনো কাস্টমাইজেশন দ্রুত করিয়ে নিতে আমাদের সরাসরি হোয়াটসঅ্যাপে নক দিন (অর্ডার: ${order.order_code})।`
                                : `For instant domain, hosting, logo, or product setup, message our team directly on WhatsApp (Order: ${order.order_code}).`}
                            </p>
                          </div>
                        </div>

                        <a
                          href={`https://wa.me/${config?.supportWhatsapp || '8801700000000'}?text=${encodeURIComponent(
                            `Hello WebKino Support, I need help setting up my store for Order ${order.order_code} (${order.template_name_en}).`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap self-start sm:self-auto flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {lang === 'bn' ? 'হোয়াটসঅ্যাপে মেসেজ দিন' : 'Chat on WhatsApp'}
                        </a>
                      </div>

                      <form
                        onSubmit={(e) => handleSaveSetup(order.id, e)}
                        className="space-y-4"
                      >
                        <div>
                          <h3 className="text-sm font-semibold text-[#231F6B] dark:text-white">
                            {t.dashboard.setupFormTitle}
                          </h3>
                          <p className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70 mt-0.5">
                            {t.dashboard.setupFormDesc}
                          </p>
                        </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1">
                            {t.dashboard.setupStoreName}
                          </label>
                          <input
                            type="text"
                            required
                            value={draft.storeName}
                            onChange={(e) =>
                              setSetupDrafts((p) => ({
                                ...p,
                                [order.id]: { ...draft, storeName: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1">
                            {t.dashboard.setupLogoUrl}
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={draft.logoUrl}
                              onChange={(e) =>
                                setSetupDrafts((p) => ({
                                  ...p,
                                  [order.id]: { ...draft, logoUrl: e.target.value },
                                }))
                              }
                              placeholder="https://... or upload"
                              className="flex-1 px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#231F6B]/20 dark:border-[#34306E] rounded-md hover:bg-[#231F6B]/5 dark:hover:bg-[#231F6B]/40 cursor-pointer whitespace-nowrap text-[#231F6B] dark:text-indigo-100">
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingId === order.id ? '...' : t.dashboard.uploadLogo}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => handleLogoUpload(order.id, e)}
                              />
                            </label>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1">
                            {t.dashboard.setupDomainInfo}
                          </label>
                          <input
                            type="text"
                            value={draft.domainInfo}
                            onChange={(e) =>
                              setSetupDrafts((p) => ({
                                ...p,
                                [order.id]: { ...draft, domainInfo: e.target.value },
                              }))
                            }
                            placeholder={t.dashboard.setupDomainPlaceholder}
                            className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1">
                            {t.dashboard.setupContactInfo}
                          </label>
                          <input
                            type="text"
                            required
                            value={draft.contactInfo}
                            onChange={(e) =>
                              setSetupDrafts((p) => ({
                                ...p,
                                [order.id]: { ...draft, contactInfo: e.target.value },
                              }))
                            }
                            className="w-full px-3 py-2 text-sm bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-md text-[#231F6B] dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        {draft.logoUrl && (
                          <img
                            src={draft.logoUrl}
                            alt="Uploaded store logo preview"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            onLoad={(e) => {
                              e.currentTarget.style.display = 'block';
                            }}
                            className="h-9 w-9 rounded object-cover border border-[#231F6B]/20 dark:border-[#34306E]"
                          />
                        )}
                        <button
                          type="submit"
                          disabled={savingSetupId === order.id}
                          className="ml-auto px-4 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-md cursor-pointer disabled:opacity-60"
                        >
                          {savingSetupId === order.id ? '...' : t.dashboard.saveSetup}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
                </section>
              );
            })
          )}
        </div>
      )}

      {certOrder && (
        <LicenseCertificateModal
          order={certOrder}
          lang={lang}
          customerName={certOrder.customer_name || user?.name || ''}
          customerEmail={user?.email || ''}
          signatureUrl={config?.ownerSignatureUrl}
          ownerName={config?.ownerName || 'Jakariya Islam'}
          onClose={() => setCertOrder(null)}
        />
      )}
    </div>
  );
}
