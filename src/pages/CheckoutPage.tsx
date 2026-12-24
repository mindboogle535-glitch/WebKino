import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, Copy, Tag, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatBDT, getTemplateImages } from '../lib/api';
import type { PaymentMethod, TemplateItem } from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';

const METHODS: PaymentMethod[] = ['bkash', 'nagad'];

interface AppliedCoupon {
  code: string;
  discountPercent: number;
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
}

export function CheckoutPage() {
  const { lang, t, user, authLoading, config } = useApp();
  const [searchParams] = useSearchParams();
  const initialSlug = searchParams.get('template') || '';

  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [selectedSlug, setSelectedSlug] = useState(initialSlug);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [customerName, setCustomerName] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdOrderCode, setCreatedOrderCode] = useState('');

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  useEffect(() => {
    apiRequest<{ templates: TemplateItem[] }>('/api/templates')
      .then((d) => {
        setTemplates(d.templates);
        if (!initialSlug && d.templates.length > 0) {
          setSelectedSlug(d.templates[0].slug);
        }
      })
      .catch(() => setTemplates([]));
  }, [initialSlug]);

  const activeTemplate =
    templates.find((tpl) => tpl.slug === selectedSlug) || templates[0] || null;
  const originalAmount = activeTemplate ? activeTemplate.price_setup : 0;
  const computedDiscountAmount =
    appliedCoupon && activeTemplate
      ? Math.min(originalAmount, Math.round((originalAmount * appliedCoupon.discountPercent) / 100))
      : 0;
  const amountDue = Math.max(0, originalAmount - computedDiscountAmount);

  const channel = config?.payments?.[paymentMethod];

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleApplyCoupon = async () => {
    if (!activeTemplate) return;
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError(
        lang === 'bn' ? 'একটি কুপন কোড লিখুন।' : 'Please enter a coupon code.'
      );
      return;
    }
    setCouponError('');
    setApplyingCoupon(true);
    try {
      const data = await apiRequest<AppliedCoupon & { valid: boolean }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code, templateSlug: activeTemplate.slug }),
        }
      );
      setAppliedCoupon({
        code: data.code,
        discountPercent: data.discountPercent,
        originalAmount: data.originalAmount,
        discountAmount: data.discountAmount,
        finalAmount: data.finalAmount,
      });
      setCouponInput(data.code);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'কুপন কোডটি সঠিক নয় বা বন্ধ আছে।'
            : 'Invalid or inactive coupon code.'
      );
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError('');
    setCouponInput('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    setError('');

    const cleanName = customerName
      .replace(/[\[\]\r\n]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cleanSender = senderNumber.trim();
    const cleanTrx = trxId.trim();
    const cleanWhatsapp = whatsappNumber.trim();

    if (cleanName.length < 2) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে আপনার পুরো নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
          : 'Please enter your name (at least 2 characters).'
      );
      return;
    }
    if (cleanSender.length < 6) {
      setError(
        lang === 'bn'
          ? 'যে নম্বর দিয়ে টাকা পাঠিয়েছেন সেটি সঠিকভাবে লিখুন।'
          : 'Please enter the phone number you sent money from.'
      );
      return;
    }
    if (cleanTrx.length < 4) {
      setError(
        lang === 'bn'
          ? 'সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।'
          : 'Please enter a valid Transaction ID (TrxID).'
      );
      return;
    }
    if (cleanWhatsapp.length < 7) {
      setError(
        lang === 'bn'
          ? 'সঠিক হোয়াটসঅ্যাপ নম্বর লিখুন।'
          : 'Please enter a valid WhatsApp contact number.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ order: { order_code: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          templateSlug: activeTemplate.slug,
          packageType: 'setup',
          couponCode: appliedCoupon?.code || undefined,
          paymentMethod,
          customerName: cleanName,
          senderNumber: cleanSender,
          trxId: cleanTrx,
          whatsappNumber: cleanWhatsapp,
          customerNotes: customerNotes.trim(),
        }),
      });
      setCreatedOrderCode(data.order.order_code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrderCode) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-8">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
          <h1 className="mt-4 text-2xl font-bold text-[#231F6B] dark:text-white">
            {t.checkout.successTitle}
          </h1>
          <p className="mt-2 font-mono text-sm font-semibold text-[#F25C05]">
            {createdOrderCode}
          </p>
          <p className="mt-3 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
            {t.checkout.successDesc}
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-block px-6 py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg"
          >
            {t.checkout.goToDashboard}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
          {t.checkout.heading}
        </h1>
        <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
          {t.checkout.subheading}
        </p>
      </div>

      {!authLoading && !user ? (
        <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-8 text-center max-w-lg mx-auto">
          <h2 className="text-lg font-semibold text-[#231F6B] dark:text-white">
            {t.checkout.loginRequiredTitle}
          </h2>
          <p className="mt-2 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
            {t.checkout.loginRequiredDesc}
          </p>
          <Link
            to={`/login?next=${encodeURIComponent(
              `/checkout?template=${selectedSlug}&pkg=setup`
            )}`}
            className="mt-6 inline-block px-6 py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg"
          >
            {t.checkout.goToLogin}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 sm:p-8 space-y-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {t.checkout.selectTemplate}
                </label>
                <select
                  value={selectedSlug}
                  onChange={(e) => setSelectedSlug(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                >
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.slug}>
                      {lang === 'bn' ? tpl.name_bn : tpl.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <p className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {t.checkout.package}
                </p>
                <div className="w-full px-3 py-2.5 text-sm font-medium bg-[#FFF3EC] dark:bg-[#F25C05]/15 border border-[#F25C05]/40 rounded-lg text-[#231F6B] dark:text-white">
                  {t.detail.pkgSetupTitle}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-2">
                {t.checkout.paymentMethod}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {METHODS.map((method) => {
                  const active = paymentMethod === method;
                  const label = method === 'bkash' ? 'bKash' : 'Nagad';
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`py-2.5 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#231F6B] text-white border-[#231F6B] dark:bg-[#F25C05] dark:border-[#F25C05]'
                          : 'bg-white dark:bg-[#0E0D26] text-[#231F6B] dark:text-indigo-100 border-[#231F6B]/20 dark:border-[#34306E] hover:border-[#231F6B]/40'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {channel && (
              <div className="p-4 rounded-lg bg-[#F7F7FC] dark:bg-[#0E0D26] border border-[#231F6B]/15 dark:border-[#34306E]">
                <p className="text-xs font-medium text-[#231F6B]/60 dark:text-indigo-200/70">
                  {t.checkout.sendTo} · {channel.label}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <p className="font-mono text-sm sm:text-base font-semibold text-[#231F6B] dark:text-white break-all">
                    {channel.number}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy(channel.number)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#231F6B] dark:text-white bg-white dark:bg-[#16143A] border border-[#231F6B]/20 dark:border-[#34306E] rounded hover:bg-[#FFF3EC] dark:hover:bg-[#F25C05]/20 shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#F25C05]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? t.checkout.copied : t.checkout.copyNumber}
                  </button>
                </div>
                <p className="mt-2 text-xs text-[#231F6B]/75 dark:text-indigo-100/80 leading-relaxed">
                  {lang === 'bn' ? channel.instructions_bn : channel.instructions_en}
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                {t.checkout.customerName}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t.checkout.customerNamePlaceholder}
                autoComplete="off"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {t.checkout.senderNumber}
                </label>
                <input
                  type="text"
                  required
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder={t.checkout.senderPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                  {t.checkout.trxId}
                </label>
                <input
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder={t.checkout.trxPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                {t.checkout.whatsappNumber}
              </label>
              <input
                type="text"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder={t.checkout.whatsappPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                {t.checkout.notes}
              </label>
              <textarea
                rows={3}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder={t.checkout.notesPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
              />
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !activeTemplate}
              className="w-full py-3 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? t.checkout.submitting : t.checkout.submitOrder}
            </button>
          </form>

          <aside className="lg:col-span-5 bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#231F6B] dark:text-white">
              {t.checkout.selectTemplate}
            </h2>
            {activeTemplate && (
              <>
                <div className="aspect-square max-w-xs mx-auto rounded-lg overflow-hidden bg-[#231F6B]/5 dark:bg-[#0E0D26]">
                  <ImageWithFallback
                    src={getTemplateImages(activeTemplate)[0] || activeTemplate.image_url}
                    alt={lang === 'bn' ? activeTemplate.name_bn : activeTemplate.name_en}
                    fallbackTitle={lang === 'bn' ? activeTemplate.name_bn : activeTemplate.name_en}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="pt-2 space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[#231F6B]/70 dark:text-indigo-200/75">
                      {lang === 'bn' ? activeTemplate.name_bn : activeTemplate.name_en}
                    </span>
                    <span className="font-medium text-[#231F6B] dark:text-white">
                      {t.catalog.withSetupLabel}
                    </span>
                  </div>

                  {/* Coupon Code Input */}
                  <div className="pt-2 border-t border-[#231F6B]/10 dark:border-[#2E2A64] space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#231F6B] dark:text-indigo-100">
                      <Tag className="w-3.5 h-3.5 text-[#F25C05]" aria-hidden="true" />
                      {t.checkout.couponLabel}
                    </label>
                    {appliedCoupon ? (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
                        <div className="text-xs">
                          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300">
                            {appliedCoupon.code}
                          </span>
                          <span className="ml-1.5 text-emerald-700 dark:text-emerald-400">
                            ({appliedCoupon.discountPercent}% {lang === 'bn' ? 'ছাড়' : 'off'})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          {t.checkout.removeCoupon}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(
                              e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                            );
                            if (couponError) setCouponError('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleApplyCoupon();
                            }
                          }}
                          maxLength={24}
                          placeholder={t.checkout.couponPlaceholder}
                          className="flex-1 min-w-0 px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
                        />
                        <button
                          type="button"
                          disabled={applyingCoupon || !couponInput.trim()}
                          onClick={() => void handleApplyCoupon()}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          {applyingCoupon ? t.checkout.applyingCoupon : t.checkout.applyCoupon}
                        </button>
                      </div>
                    )}
                    {couponError && (
                      <p className="text-xs text-red-700 dark:text-red-400">{couponError}</p>
                    )}
                  </div>

                  {appliedCoupon && (
                    <div className="pt-2 space-y-1.5 text-xs">
                      <div className="flex justify-between text-[#231F6B]/65 dark:text-indigo-200/70">
                        <span>{t.checkout.originalPrice}</span>
                        <span className="font-mono tabular-nums line-through">
                          {formatBDT(originalAmount, lang)}
                        </span>
                      </div>
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                        <span>
                          {t.checkout.discountLabel} ({appliedCoupon.discountPercent}%)
                        </span>
                        <span className="font-mono tabular-nums">
                          -{formatBDT(computedDiscountAmount, lang)}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between pt-3 border-t border-[#231F6B]/12 dark:border-[#2E2A64] text-base font-bold">
                    <span className="text-[#231F6B] dark:text-white">{t.checkout.amountDue}</span>
                    <span className="font-mono tabular-nums text-[#F25C05]">
                      {formatBDT(amountDue, lang)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
