import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function AboutSection() {
  const { t, config } = useApp();
  const whatsappNumber = config?.supportWhatsapp || '8801700000000';
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    'Hello WebKino team, I would like to know more about your e-commerce websites.'
  )}`;

  return (
    <section
      id="about"
      aria-labelledby="about-webkino-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 scroll-mt-24 border-t border-[#231F6B]/12 dark:border-[#2E2A64]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-6">
          <p className="text-xs font-semibold text-[#D94E00] dark:text-[#FF8A4C] tracking-wide mb-3">
            {t.about.eyebrow}
          </p>
          <h2
            id="about-webkino-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#231F6B] dark:text-white"
          >
            {t.about.heading}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#231F6B]/80 dark:text-indigo-100/85">
            {t.about.intro}
          </p>
          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[#231F6B]/70 dark:text-indigo-100/75">
            {t.about.body}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              to="/#templates"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-[#F25C05] dark:hover:bg-[#D94E00] rounded-lg transition-colors whitespace-nowrap"
            >
              {t.about.ctaTemplates}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#231F6B] dark:text-white bg-white dark:bg-[#16143A] border border-[#231F6B]/20 dark:border-[#3B3678] hover:border-[#231F6B]/45 dark:hover:border-[#F25C05] rounded-lg transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-[#F25C05]" aria-hidden="true" />
              {t.about.ctaContact}
            </a>
          </div>
        </div>

        <div className="lg:col-span-6 lg:pl-8 lg:border-l border-[#231F6B]/12 dark:border-[#2E2A64]">
          <dl className="divide-y divide-[#231F6B]/12 dark:divide-[#2E2A64]">
            {t.about.pillars.map((pillar, index) => (
              <div key={pillar.title} className={index === 0 ? 'pb-6' : 'py-6'}>
                <dt className="flex items-baseline gap-3">
                  <span className="font-mono text-xs font-semibold text-[#F25C05] tabular-nums">
                    0{index + 1}
                  </span>
                  <span className="text-base font-semibold text-[#231F6B] dark:text-white">
                    {pillar.title}
                  </span>
                </dt>
                <dd className="mt-1.5 pl-7 text-sm leading-relaxed text-[#231F6B]/70 dark:text-indigo-100/75">
                  {pillar.desc}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
