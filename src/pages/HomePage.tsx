import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, apiRequest, formatBDT, getSafeHttpUrl, getTemplateImages } from '../lib/api';
import type { TemplateCategory, TemplateItem } from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { ServiceRatingsSection } from '../components/ServiceRatingsSection';
import { AboutSection } from '../components/AboutSection';

function TemplateCardGallery({
  slug,
  name,
  images,
  lang,
}: {
  slug: string;
  name: string;
  images: string[];
  lang: 'en' | 'bn';
}) {
  const [idx, setIdx] = useState(0);
  const currentIdx = idx < images.length ? idx : 0;
  const activeSrc = images[currentIdx] || '';
  const hasMultiple = images.length > 1;

  return (
    <div className="relative aspect-square overflow-hidden bg-[#231F6B]/5 dark:bg-[#0E0D26]">
      <Link to={`/templates/${slug}`} className="block w-full h-full">
        <ImageWithFallback
          src={activeSrc}
          alt={name}
          fallbackTitle={name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </Link>
      {hasMultiple && (
        <>
          <button
            type="button"
            aria-label={lang === 'bn' ? 'আগের ছবি' : 'Previous image'}
            onClick={() => setIdx((prev) => (prev - 1 + images.length) % images.length)}
            className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={lang === 'bn' ? 'পরের ছবি' : 'Next image'}
            onClick={() => setIdx((prev) => (prev + 1) % images.length)}
            className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="absolute inset-x-0 bottom-2.5 z-10 flex items-center justify-center gap-1.5">
            {images.map((_, dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                aria-label={`${lang === 'bn' ? 'ছবি' : 'Image'} ${dotIdx + 1}`}
                onClick={() => setIdx(dotIdx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  dotIdx === currentIdx
                    ? 'w-4 bg-[#F25C05]'
                    : 'w-1.5 bg-white/80 hover:bg-white'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const DEFAULT_HERO_IMAGE = '/assets/aistudio/WebKino-poster_26b20b9e.png';
const CATEGORY_LIST: Array<'all' | TemplateCategory> = [
  'all',
  'fashion',
  'electronics',
  'grocery',
  'cosmetics',
];

export function HomePage() {
  const { lang, t, searchQuery, setSearchQuery, config } = useApp();
  const heroImageSrc = config?.heroImageUrl || DEFAULT_HERO_IMAGE;
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isWakeError, setIsWakeError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [category, setCategory] = useState<'all' | TemplateCategory>('all');
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const trimmed = searchQuery.trim();
    const delay = !hasFetchedRef.current || trimmed === '' || retryTick > 0 ? 0 : 180;

    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      setIsWakeError(false);

      const params = new URLSearchParams();
      if (trimmed) params.set('q', trimmed);

      const query = params.toString();
      apiRequest<{ templates: TemplateItem[] }>(`/api/templates${query ? `?${query}` : ''}`)
        .then((data) => {
          if (!cancelled) {
            hasFetchedRef.current = true;
            setTemplates(data.templates);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          if (err instanceof ApiError && (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504)) {
            setIsWakeError(true);
            setError('wake');
            return;
          }
          setError(err instanceof Error ? err.message : 'Failed to load templates.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, retryTick]);

  return (
    <div>
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8A4C] tracking-wide mb-4">
              {t.hero.eyebrow}
            </p>
            <h1 className="text-[clamp(2.15rem,4vw,3.4rem)] font-bold tracking-tight leading-[1.12] text-[#231F6B] dark:text-white">
              {t.hero.title}
            </h1>
            <p className="mt-5 text-base sm:text-[17px] leading-relaxed text-[#231F6B]/75 dark:text-indigo-100/80 max-w-xl">
              {t.hero.subtitle}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/#templates"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors whitespace-nowrap shadow-sm"
              >
                {t.hero.ctaPrimary}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/#services"
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#231F6B] dark:text-white bg-white dark:bg-[#16143A] border border-[#231F6B]/25 dark:border-[#3B3678] hover:border-[#231F6B]/50 dark:hover:border-[#F25C05] rounded-lg transition-colors whitespace-nowrap"
              >
                {t.hero.ctaSecondary}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 flex items-center justify-center w-full">
            <div className="w-full aspect-video rounded-xl overflow-hidden border border-[#231F6B]/15 dark:border-[#34306E] bg-white dark:bg-[#16143A] shadow-md">
              <ImageWithFallback
                src={heroImageSrc}
                alt="WebKino storefront templates displayed on a modern studio desk"
                fallbackTitle="WebKino Studio"
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>
        </div>

        {/* Full-width 3-column value row below hero split */}
        <div className="mt-14 pt-8 border-t border-[#231F6B]/12 dark:border-[#2E2A64] grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <h2 className="text-sm font-semibold text-[#231F6B] dark:text-white">
              {t.hero.trust1Title}
            </h2>
            <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
              {t.hero.trust1Desc}
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#231F6B] dark:text-white">
              {t.hero.trust2Title}
            </h2>
            <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
              {t.hero.trust2Desc}
            </p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#231F6B] dark:text-white">
              {t.hero.trust3Title}
            </h2>
            <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
              {t.hero.trust3Desc}
            </p>
          </div>
        </div>
      </section>

      {/* Template Marketplace Section */}
      <section
        id="templates"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 scroll-mt-24 border-t border-[#231F6B]/12 dark:border-[#2E2A64]"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
              {t.catalog.heading}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-[#231F6B]/70 dark:text-indigo-100/75 max-w-2xl">
              {t.catalog.subheading}
            </p>
          </div>

          {searchQuery.trim() && (
            <div className="flex items-center gap-2 text-xs text-[#231F6B]/75 dark:text-indigo-200/80 shrink-0">
              <span>
                {lang === 'bn' ? 'সার্চ:' : 'Search:'}{' '}
                <strong className="font-semibold text-[#1A1845] dark:text-white">
                  “{searchQuery.trim()}”
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1 font-semibold text-[#D94E00] dark:text-[#FF945C] hover:underline cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                {t.catalog.clearFilter}
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-xl border border-[#231F6B]/10 dark:border-[#2E2A64] bg-white dark:bg-[#16143A] overflow-hidden animate-pulse"
              >
                <div className="aspect-square bg-[#231F6B]/10 dark:bg-[#231F6B]/40" />
                <div className="p-6 space-y-3">
                  <div className="h-4 w-32 bg-[#231F6B]/10 dark:bg-[#231F6B]/40 rounded" />
                  <div className="h-6 w-52 bg-[#231F6B]/10 dark:bg-[#231F6B]/40 rounded" />
                  <div className="h-4 w-full bg-[#231F6B]/10 dark:bg-[#231F6B]/40 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="py-12 px-6 text-center border border-red-200 dark:border-red-900/50 rounded-xl bg-red-50/50 dark:bg-red-950/20">
            <p className="text-sm text-red-700 dark:text-red-400">
              {isWakeError
                ? lang === 'bn'
                  ? 'সার্ভার চালু হতে একটু সময় নিচ্ছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
                  : 'The server is waking up or temporarily unreachable. Please try again.'
                : error}
            </p>
            <button
              type="button"
              onClick={() => setRetryTick((tick) => tick + 1)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
          </div>
        ) : templates.length === 0 ? (
          <div className="py-16 text-center border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl bg-white dark:bg-[#16143A]">
            {category === 'all' && !searchQuery.trim() ? (
              <p className="text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
                {lang === 'bn'
                  ? 'এখনো কোনো টেমপ্লেট পাবলিশ করা হয়নি।'
                  : 'No templates published yet.'}
              </p>
            ) : (
              <>
                <p className="text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
                  {t.catalog.noResults}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setSearchQuery('');
                  }}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-md cursor-pointer"
                >
                  {t.catalog.clearFilter}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {templates.map((tpl) => {
              const name = lang === 'bn' ? tpl.name_bn : tpl.name_en;
              const tagline = lang === 'bn' ? tpl.tagline_bn : tpl.tagline_en;
              const demoUrl = getSafeHttpUrl(tpl.live_demo_url);
              const images = getTemplateImages(tpl);
              return (
                <article
                  key={tpl.id}
                  className="group flex flex-col bg-white dark:bg-[#16143A] border border-[#231F6B]/12 dark:border-[#34306E] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#231F6B]/30 dark:hover:border-[#F25C05]/60"
                >
                  <TemplateCardGallery
                    slug={tpl.slug}
                    name={name}
                    images={images}
                    lang={lang}
                  />

                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      {tpl.tech_stack.length > 0 && (
                        <div className="text-xs text-[#231F6B]/60 dark:text-indigo-200/70 flex flex-wrap items-center gap-x-2 gap-y-1 mb-2">
                          <span>{tpl.tech_stack.slice(0, 3).join(' / ')}</span>
                        </div>
                      )}

                      <h3 className="text-xl font-semibold text-[#231F6B] dark:text-white tracking-tight">
                        <Link
                          to={`/templates/${tpl.slug}`}
                          className="hover:text-[#F25C05] transition-colors"
                        >
                          {name}
                        </Link>
                      </h3>
                      <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
                        {tagline}
                      </p>
                    </div>

                    <div className="mt-6 pt-5 border-t border-[#231F6B]/10 dark:border-[#2E2A64] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] text-[#231F6B]/55 dark:text-indigo-200/65">
                          {t.catalog.withSetupLabel}
                        </p>
                        <p className="text-lg font-bold font-mono tabular-nums text-[#D94E00] dark:text-[#FF8A4C]">
                          {formatBDT(tpl.price_setup, lang)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {demoUrl && (
                          <a
                            href={demoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#231F6B] dark:text-white border border-[#231F6B]/25 dark:border-[#3E3A7A] hover:bg-[#231F6B]/5 dark:hover:bg-[#231F6B]/60 rounded-md transition-colors whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {t.catalog.liveDemo}
                          </a>
                        )}
                        <Link
                          to={`/templates/${tpl.slug}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-md transition-colors whitespace-nowrap"
                        >
                          {t.catalog.viewDetails}
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Done-For-You Setup Service & Comparison */}
      <section
        id="services"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-24 border-t border-[#231F6B]/12 dark:border-[#2E2A64]"
      >
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white">
            {t.services.heading}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[#231F6B]/70 dark:text-indigo-100/75">
            {t.services.subheading}
          </p>
        </div>

        <div className="p-8 sm:p-10 rounded-xl bg-[#231F6B] text-white border border-[#231F6B] dark:border-[#F25C05]/50">
          <p className="text-xs font-semibold text-[#FF8A4C]">
            {t.services.plan1Name}
          </p>
          <h3 className="mt-1.5 text-2xl font-bold text-white">
            {t.services.plan1Title}
          </h3>
          <p className="mt-1.5 text-sm text-indigo-100/80">
            {t.services.plan1PriceNote}
          </p>
          <ul className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
            {t.services.plan1Items.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-white/95">
                <Check className="w-4 h-4 text-[#F25C05] mt-0.5 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 4-step workflow */}
        <div className="mt-14 pt-12 border-t border-[#231F6B]/12 dark:border-[#2E2A64]">
          <h3 className="text-lg font-semibold text-[#231F6B] dark:text-white mb-8">
            {t.services.stepHeading}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {t.services.steps.map((step) => (
              <div key={step.num}>
                <p className="font-mono text-xs font-semibold text-[#F25C05] tabular-nums">
                  {step.num}
                </p>
                <h4 className="mt-2 text-base font-semibold text-[#231F6B] dark:text-white">
                  {step.title}
                </h4>
                <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75 leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Service Ratings & Customer Reviews */}
      <ServiceRatingsSection />

      {/* About WebKino (SEO-friendly brand overview above footer) */}
      <AboutSection />
    </div>
  );
}
