import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatBDT, getSafeHttpUrl, getTemplateImages } from '../lib/api';
import type { TemplateItem } from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';

export function TemplateDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { lang, t } = useApp();
  const [template, setTemplate] = useState<TemplateItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setActiveImgIdx(0);
    apiRequest<{ template: TemplateItem }>(`/api/templates/${encodeURIComponent(slug)}`)
      .then((data) => {
        if (!cancelled) setTemplate(data.template);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Template not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 min-h-[70vh]">
        <div className="h-96 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (error || !template) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <p className="text-base text-[#231F6B] dark:text-indigo-100">{error || 'Template not found.'}</p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#F25C05] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.detail.backToCatalog}
        </Link>
      </div>
    );
  }

  const name = lang === 'bn' ? template.name_bn : template.name_en;
  const tagline = lang === 'bn' ? template.tagline_bn : template.tagline_en;
  const description = lang === 'bn' ? template.description_bn : template.description_en;
  const features = lang === 'bn' ? template.features_bn : template.features_en;
  const activePrice = template.price_setup;
  const demoUrl = getSafeHttpUrl(template.live_demo_url);
  const images = getTemplateImages(template);
  const currentIdx = activeImgIdx < images.length ? activeImgIdx : 0;
  const activeImageSrc = images[currentIdx] || template.image_url;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link
        to="/#templates"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#231F6B]/70 dark:text-indigo-200/75 hover:text-[#231F6B] dark:hover:text-white transition-colors mb-8"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.detail.backToCatalog}
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-6 space-y-8">
          <div>
            <div className="relative aspect-square rounded-xl overflow-hidden border border-[#231F6B]/12 dark:border-[#34306E] bg-white dark:bg-[#16143A]">
              <ImageWithFallback
                src={activeImageSrc}
                alt={`${name} — ${currentIdx + 1}`}
                fallbackTitle={name}
                className="w-full h-full object-cover"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label={lang === 'bn' ? 'আগের ছবি' : 'Previous image'}
                    onClick={() =>
                      setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={lang === 'bn' ? 'পরের ছবি' : 'Next image'}
                    onClick={() => setActiveImgIdx((prev) => (prev + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-mono tabular-nums">
                    {currentIdx + 1} / {images.length}
                  </span>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="mt-3 grid grid-cols-5 gap-2.5 sm:gap-3">
                {images.map((url, idx) => (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    aria-label={`${name} ${idx + 1}`}
                    onClick={() => setActiveImgIdx(idx)}
                    className={`aspect-square rounded-lg overflow-hidden border-2 bg-white dark:bg-[#16143A] transition-all cursor-pointer ${
                      idx === currentIdx
                        ? 'border-[#F25C05] ring-2 ring-[#F25C05]/25 opacity-100'
                        : 'border-[#231F6B]/15 dark:border-[#34306E] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ImageWithFallback
                      src={url}
                      alt={`${name} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <h2 className="text-lg font-semibold text-[#231F6B] dark:text-white mb-4">
              {t.detail.includedFeatures}
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {features.map((feat) => (
                <li
                  key={feat}
                  className="flex items-start gap-2.5 text-sm text-[#231F6B]/85 dark:text-indigo-100/85"
                >
                  <Check className="w-4 h-4 text-[#F25C05] mt-0.5 shrink-0" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {description && (
            <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-5 sm:p-6">
              <h2 className="text-lg font-semibold text-[#231F6B] dark:text-white mb-3">
                {lang === 'bn' ? 'বিবরণ' : 'Description'}
              </h2>
              <div className="text-sm text-[#231F6B]/85 dark:text-indigo-100/85 leading-relaxed whitespace-pre-wrap break-words">
                {description}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-6 lg:sticky lg:top-24 space-y-6">
          <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 sm:p-8">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
              {name}
            </h1>
            <p className="mt-2 text-sm text-[#231F6B]/80 dark:text-indigo-100/85 leading-relaxed">
              {tagline}
            </p>

            <div className="mt-7">
              <p className="text-xs font-semibold text-[#231F6B] dark:text-white mb-3">
                {t.detail.choosePackage}
              </p>

              <div className="p-4 rounded-lg border border-[#F25C05] bg-[#FFF3EC] dark:bg-[#F25C05]/15">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#231F6B] dark:text-white">
                    {t.detail.pkgSetupTitle}
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums text-[#D94E00] dark:text-[#FF8A4C]">
                    {formatBDT(activePrice, lang)}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#231F6B]/75 dark:text-indigo-100/80 leading-relaxed">
                  {t.detail.pkgSetupDesc}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() =>
                  navigate(`/checkout?template=${encodeURIComponent(template.slug)}&pkg=setup`)
                }
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors cursor-pointer"
              >
                {t.detail.proceedCheckout} — {formatBDT(activePrice, lang)}
              </button>

              {demoUrl && (
                <a
                  href={demoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 text-sm font-semibold text-[#231F6B] dark:text-white border border-[#231F6B]/25 dark:border-[#3E3A7A] hover:bg-[#231F6B]/5 dark:hover:bg-[#231F6B]/40 rounded-lg transition-colors flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  {t.detail.previewLiveDemo}
                </a>
              )}
            </div>

            <p className="mt-4 text-xs text-[#231F6B]/60 dark:text-indigo-200/70 leading-relaxed">
              {t.detail.deliveryNote}
            </p>
          </div>

          <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-[#231F6B] dark:text-white mb-2">
              {t.detail.techStack}
            </h2>
            <p className="text-sm text-[#231F6B]/75 dark:text-indigo-100/80">
              {template.tech_stack.join(' · ')}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
