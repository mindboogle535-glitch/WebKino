import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Moon, Sun, LogOut, Search, ChevronDown, LayoutGrid, ArrowUpRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getSafeDestinationUrl } from '../lib/api';
import { ManagementSystemIcon } from '../lib/managementIcons';
import { WebKinoLogo } from './WebKinoLogo';

export function Navbar() {
  const {
    lang,
    setLang,
    t,
    user,
    logout,
    theme,
    toggleTheme,
    searchQuery,
    setSearchQuery,
    managementSystems,
    refreshManagementSystems,
  } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileMgmtOpen, setMobileMgmtOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLDivElement>(null);
  const compactSearchRef = useRef<HTMLInputElement>(null);
  const megaCloseTimerRef = useRef<number | null>(null);

  const cancelMegaClose = () => {
    if (megaCloseTimerRef.current !== null) {
      window.clearTimeout(megaCloseTimerRef.current);
      megaCloseTimerRef.current = null;
    }
  };

  const openMegaMenu = () => {
    cancelMegaClose();
    if (!megaOpen) {
      void refreshManagementSystems();
    }
    setMegaOpen(true);
    setSearchOpen(false);
  };

  const scheduleMegaClose = () => {
    cancelMegaClose();
    megaCloseTimerRef.current = window.setTimeout(() => {
      setMegaOpen(false);
      megaCloseTimerRef.current = null;
    }, 160);
  };

  useEffect(() => {
    return () => cancelMegaClose();
  }, []);

  // Smooth scroll shrink with rAF throttling + hysteresis to prevent flicker at threshold
  useEffect(() => {
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const y = window.scrollY;
      setScrolled((prev) => (prev ? y > 16 : y > 40));
    };
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
    setMegaOpen(false);
    setMobileMgmtOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => compactSearchRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!mobileOpen && !searchOpen && !megaOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setSearchOpen(false);
        setMegaOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileOpen(false);
        setSearchOpen(false);
        setMegaOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileOpen, searchOpen, megaOpen]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate('/#templates');
    } else {
      const el = document.getElementById('templates');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const dashboardHref =
    user?.role === 'admin' ? '/admin' : user?.role === 'sub_admin' ? '/sub-admin' : '/dashboard';
  const isTemplatesActive =
    location.pathname.startsWith('/templates') ||
    (location.pathname === '/' && location.hash === '#templates');
  const isServicesActive = location.pathname === '/' && location.hash === '#services';
  const isManagementActive = megaOpen;
  const isDashboardActive = location.pathname.startsWith(dashboardHref);
  const hasSearch = searchQuery.trim().length > 0;
  const validManagementSystems = managementSystems.filter(
    (sys) => sys.status === 'active' && Boolean(getSafeDestinationUrl(sys.destination_url))
  );

  const navLinkClass = (active: boolean) =>
    `relative whitespace-nowrap shrink-0 py-2 text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] focus-visible:rounded-full after:content-[''] after:absolute after:inset-x-0 after:bottom-0.5 after:h-[2px] after:rounded-full after:bg-[#F25C05] after:transition-[opacity,transform] after:duration-200 after:origin-center ${
      active
        ? 'text-[#1A1845] dark:text-white dark:tracking-[0.01em] after:opacity-100 after:scale-x-100'
        : 'text-[#231F6B]/78 dark:text-indigo-100/82 hover:text-[#1A1845] dark:hover:text-white dark:tracking-[0.01em] after:opacity-0 after:scale-x-0 hover:after:opacity-45 hover:after:scale-x-100'
    }`;

  const mobileLinkClass = (active: boolean) =>
    `flex items-center min-h-[44px] px-4 rounded-2xl text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] ${
      active
        ? 'bg-[#231F6B]/[0.07] dark:bg-white/[0.11] text-[#B83E00] dark:text-[#FF945C] font-semibold'
        : 'text-[#1A1845] dark:text-indigo-50 font-medium hover:bg-[#231F6B]/[0.05] dark:hover:bg-white/[0.07]'
    }`;

  const themeLabel = theme === 'light' ? t.nav.darkMode : t.nav.lightMode;
  const searchLabel = lang === 'bn' ? 'টেমপ্লেট খুঁজুন' : 'Search templates';

  return (
    <header className="sticky top-0 z-40 pointer-events-none h-[74px] md:h-[84px] px-3 sm:px-6 lg:px-8 pt-3 md:pt-4">
      <div
        ref={headerRef}
        className={`mx-auto w-full transition-[max-width,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          scrolled ? 'max-w-[76rem] -translate-y-1.5' : 'max-w-7xl translate-y-0'
        }`}
      >
        <div
          className={`pointer-events-auto glass-header-pill ${
            scrolled
              ? 'is-scrolled h-[50px] md:h-[56px] pl-3 pr-1 sm:pl-4 sm:pr-1.5 xl:pl-5 xl:pr-2 gap-1.5 md:gap-3 xl:gap-4'
              : 'h-[58px] md:h-[66px] pl-3.5 pr-1.5 sm:pl-5 sm:pr-2.5 xl:pl-6 xl:pr-3 gap-2 md:gap-4 xl:gap-6'
          } rounded-full flex items-center justify-between`}
        >
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className={`inline-flex items-center shrink-0 rounded-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent ${
              scrolled ? 'scale-[0.94]' : 'scale-100'
            }`}
            aria-label="WebKino home"
          >
            <span className="xl:hidden">
              <WebKinoLogo size="sm" />
            </span>
            <span className="hidden xl:inline-flex">
              <WebKinoLogo size="md" />
            </span>
          </Link>

          {/* Zone 2: Public Navigation Links */}
          <nav
            className={`hidden md:flex items-center transition-[gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              scrolled ? 'gap-2.5 lg:gap-3.5 xl:gap-5' : 'gap-3 lg:gap-4 xl:gap-6'
            }`}
            aria-label="Main navigation"
          >
            <Link
              to="/#templates"
              aria-current={isTemplatesActive ? 'page' : undefined}
              className={navLinkClass(isTemplatesActive)}
            >
              {t.nav.templates}
            </Link>
            <Link
              to="/#services"
              aria-current={isServicesActive ? 'page' : undefined}
              className={navLinkClass(isServicesActive)}
            >
              {t.nav.services}
            </Link>
            <div
              className="relative"
              onMouseEnter={openMegaMenu}
              onMouseLeave={scheduleMegaClose}
            >
              <button
                type="button"
                aria-expanded={megaOpen}
                aria-haspopup="true"
                aria-controls="management-systems-mega-menu"
                onClick={() => {
                  if (megaOpen) {
                    setMegaOpen(false);
                  } else {
                    openMegaMenu();
                  }
                }}
                className={`${navLinkClass(isManagementActive)} inline-flex items-center gap-1 cursor-pointer`}
              >
                <span>{t.nav.managementSystem}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    megaOpen ? 'rotate-180 text-[#F25C05]' : 'opacity-70'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
            <Link
              to={dashboardHref}
              aria-current={isDashboardActive ? 'page' : undefined}
              className={navLinkClass(isDashboardActive)}
            >
              {t.nav.dashboard}
            </Link>
          </nav>

          {/* Zone 3: Search, Theme, Language & Primary Action */}
          <div
            className={`hidden md:flex items-center shrink-0 transition-[gap] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              scrolled ? 'gap-1 xl:gap-2' : 'gap-1.5 xl:gap-2.5'
            }`}
          >
            {/* Inline Glass Search Box (lg+) */}
            <form
              onSubmit={handleSearchSubmit}
              role="search"
              className="hidden lg:flex items-center relative"
            >
              <Search
                className="w-4 h-4 text-[#231F6B]/55 dark:text-indigo-200/65 absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.catalog.searchPlaceholder}
                aria-label={searchLabel}
                className={`glass-header-search h-10 pl-9 ${
                  hasSearch ? 'pr-8' : 'pr-3.5'
                } rounded-full text-[13px] text-[#1A1845] dark:text-white placeholder:text-[#231F6B]/50 dark:placeholder:text-indigo-200/55 bg-[#231F6B]/[0.055] dark:bg-white/[0.08] border border-[#231F6B]/[0.1] dark:border-white/[0.12] hover:border-[#231F6B]/20 dark:hover:border-white/22 focus:outline-none focus:ring-2 focus:ring-[#F25C05]/70 focus:bg-white/85 dark:focus:bg-white/[0.13] transition-[width,background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  scrolled ? 'w-36 xl:w-48' : 'w-40 xl:w-56'
                }`}
              />
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                  className="w-6 h-6 rounded-full inline-flex items-center justify-center absolute right-2 text-[#231F6B]/60 dark:text-indigo-200/70 hover:text-[#1A1845] dark:hover:text-white hover:bg-[#231F6B]/10 dark:hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </form>

            {/* Expandable Search Trigger (md tablet only) */}
            <button
              type="button"
              onClick={() => {
                setSearchOpen((o) => !o);
                setMobileOpen(false);
              }}
              aria-expanded={searchOpen}
              aria-controls="compact-header-search"
              aria-label={searchLabel}
              title={searchLabel}
              className={`lg:hidden w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors duration-200 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] ${
                searchOpen || hasSearch
                  ? 'bg-[#231F6B]/[0.08] dark:bg-white/[0.14] text-[#B83E00] dark:text-[#FF945C]'
                  : 'text-[#231F6B]/80 dark:text-indigo-100/85 hover:text-[#1A1845] dark:hover:text-white hover:bg-[#231F6B]/[0.07] dark:hover:bg-white/[0.11]'
              }`}
            >
              <Search className="w-[17px] h-[17px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              aria-pressed={theme === 'dark'}
              title={themeLabel}
              className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[#231F6B]/80 dark:text-indigo-100/85 hover:text-[#1A1845] dark:hover:text-white hover:bg-[#231F6B]/[0.07] dark:hover:bg-white/[0.11] transition-colors duration-200 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
            >
              {theme === 'light' ? (
                <Moon className="w-[17px] h-[17px]" aria-hidden="true" />
              ) : (
                <Sun className="w-[17px] h-[17px]" aria-hidden="true" />
              )}
            </button>

            <div
              className="flex items-center p-0.5 rounded-full bg-[#231F6B]/[0.06] dark:bg-white/[0.08] border border-[#231F6B]/[0.09] dark:border-white/[0.1]"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`h-8 px-2 xl:px-2.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] ${
                  lang === 'en'
                    ? 'bg-white text-[#1A1845] shadow-xs dark:bg-white/20 dark:text-white'
                    : 'text-[#231F6B]/72 dark:text-indigo-100/75 hover:text-[#1A1845] dark:hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('bn')}
                aria-pressed={lang === 'bn'}
                className={`h-8 px-2 xl:px-2.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] ${
                  lang === 'bn'
                    ? 'bg-white text-[#1A1845] shadow-xs dark:bg-white/20 dark:text-white'
                    : 'text-[#231F6B]/72 dark:text-indigo-100/75 hover:text-[#1A1845] dark:hover:text-white'
                }`}
              >
                বাংলা
              </button>
            </div>

            <span
              className="hidden xl:block h-5 w-px bg-[#231F6B]/12 dark:bg-white/15 mx-0.5"
              aria-hidden="true"
            />

            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="h-10 px-4 xl:px-5 rounded-full text-[13px] font-semibold text-[#1A1845] dark:text-white bg-[#231F6B]/[0.08] hover:bg-[#231F6B]/[0.14] dark:bg-white/[0.12] dark:hover:bg-white/[0.19] border border-[#231F6B]/14 dark:border-white/16 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {t.nav.signOut}
              </button>
            ) : (
              <Link
                to="/login"
                className="h-10 px-4 xl:px-5 rounded-full text-[13px] font-semibold text-white bg-[#231F6B] hover:bg-[#191650] shadow-[0_4px_14px_-4px_rgba(35,31,107,0.45)] dark:bg-white dark:text-[#121032] dark:hover:bg-indigo-50 dark:shadow-[0_4px_14px_-4px_rgba(0,0,0,0.5)] transition-colors duration-200 whitespace-nowrap shrink-0 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
              >
                {t.nav.signIn}
              </Link>
            )}
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((o) => !o);
                setMobileOpen(false);
              }}
              aria-expanded={searchOpen}
              aria-controls="compact-header-search"
              aria-label={searchLabel}
              className={`w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05] ${
                searchOpen || hasSearch
                  ? 'bg-[#231F6B]/[0.08] dark:bg-white/[0.14] text-[#B83E00] dark:text-[#FF945C]'
                  : 'text-[#1A1845] dark:text-indigo-50 hover:bg-[#231F6B]/[0.07] dark:hover:bg-white/[0.1]'
              }`}
            >
              <Search className="w-[17px] h-[17px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={themeLabel}
              aria-pressed={theme === 'dark'}
              className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[#1A1845] dark:text-indigo-50 hover:bg-[#231F6B]/[0.07] dark:hover:bg-white/[0.1] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
            >
              {theme === 'light' ? (
                <Moon className="w-[17px] h-[17px]" aria-hidden="true" />
              ) : (
                <Sun className="w-[17px] h-[17px]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
              aria-label={lang === 'en' ? 'বাংলায় পরিবর্তন করুন' : 'Switch to English'}
              className="hidden min-[360px]:inline-flex items-center justify-center h-10 px-2.5 rounded-full text-xs font-semibold text-[#1A1845] dark:text-indigo-50 bg-[#231F6B]/[0.06] dark:bg-white/[0.09] border border-[#231F6B]/10 dark:border-white/12 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
            >
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen((o) => !o);
                setSearchOpen(false);
              }}
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
              aria-label={lang === 'bn' ? 'মেনু খুলুন বা বন্ধ করুন' : 'Toggle navigation menu'}
              className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[#1A1845] dark:text-indigo-50 hover:bg-[#231F6B]/[0.07] dark:hover:bg-white/[0.1] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Desktop Dynamic Management Systems Mega Dropdown */}
        {megaOpen && (
          <div
            id="management-systems-mega-menu"
            onMouseEnter={cancelMegaClose}
            onMouseLeave={scheduleMegaClose}
            className="hidden md:block pointer-events-auto relative mx-auto w-[min(46rem,calc(100vw-2rem))] pt-2.5 z-50"
          >
            <div className="glass-header-panel rounded-3xl p-5 sm:p-6 shadow-[0_24px_60px_-20px_rgba(26,24,69,0.28)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)]">
              <div className="flex items-center justify-between gap-3 pb-3.5 mb-4 border-b border-[#231F6B]/10 dark:border-white/12">
                <p className="text-xs font-semibold tracking-wide text-[#231F6B]/75 dark:text-indigo-200/80">
                  {t.nav.managementSystem}
                </p>
                {validManagementSystems.length > 0 && (
                  <span className="text-[11px] font-medium text-[#231F6B]/55 dark:text-indigo-200/60 tabular-nums">
                    {validManagementSystems.length}
                  </span>
                )}
              </div>

              {validManagementSystems.length === 0 ? (
                <div className="py-8 px-4 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-[#231F6B]/[0.06] dark:bg-white/[0.08] border border-[#231F6B]/10 dark:border-white/12 flex items-center justify-center text-[#F25C05]">
                    <LayoutGrid className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-semibold text-[#1A1845] dark:text-white">
                    {t.nav.managementSystemsEmptyTitle}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#231F6B]/70 dark:text-indigo-200/75 max-w-sm mx-auto leading-relaxed">
                    {t.nav.managementSystemsEmptyDesc}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {validManagementSystems.map((sys) => {
                    const dest = getSafeDestinationUrl(sys.destination_url)!;
                    const cardClass =
                      'group flex items-start gap-3.5 p-3.5 rounded-2xl border border-transparent hover:border-[#231F6B]/12 dark:hover:border-white/14 hover:bg-[#231F6B]/[0.045] dark:hover:bg-white/[0.07] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]';
                    const cardInner = (
                      <>
                        <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] dark:bg-[#F25C05]/18 border border-[#F25C05]/20 flex items-center justify-center text-[#D94E00] dark:text-[#FF8A4C] shrink-0 overflow-hidden">
                          <ManagementSystemIcon
                            icon={sys.icon}
                            alt={sys.name}
                            className="w-5 h-5"
                            imgClassName="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#1A1845] dark:text-white group-hover:text-[#F25C05] transition-colors truncate">
                              {sys.name}
                            </span>
                            {dest.external && (
                              <ArrowUpRight
                                className="w-3.5 h-3.5 text-[#231F6B]/45 dark:text-indigo-200/50 group-hover:text-[#F25C05] shrink-0 transition-colors"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          {sys.description && (
                            <p className="mt-0.5 text-xs text-[#231F6B]/68 dark:text-indigo-200/72 leading-relaxed line-clamp-2">
                              {sys.description}
                            </p>
                          )}
                        </div>
                      </>
                    );

                    if (dest.external) {
                      return (
                        <a
                          key={sys.id}
                          href={dest.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMegaOpen(false)}
                          className={cardClass}
                        >
                          {cardInner}
                        </a>
                      );
                    }
                    return (
                      <Link
                        key={sys.id}
                        to={dest.url}
                        onClick={() => setMegaOpen(false)}
                        className={cardClass}
                      >
                        {cardInner}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Expandable Floating Glass Search Panel (mobile & md tablet) */}
        {searchOpen && (
          <div
            id="compact-header-search"
            className="lg:hidden pointer-events-auto glass-header-panel rounded-full mt-2 p-1.5"
          >
            <form onSubmit={handleSearchSubmit} role="search" className="relative flex items-center">
              <Search
                className="w-4 h-4 text-[#231F6B]/55 dark:text-indigo-200/65 absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={compactSearchRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.catalog.searchPlaceholder}
                aria-label={searchLabel}
                className="glass-header-search w-full h-11 pl-10 pr-20 rounded-full text-sm text-[#1A1845] dark:text-white placeholder:text-[#231F6B]/50 dark:placeholder:text-indigo-200/55 bg-[#231F6B]/[0.045] dark:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-[#F25C05]/70"
              />
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    compactSearchRef.current?.focus();
                  }}
                  aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                  className="w-8 h-8 rounded-full inline-flex items-center justify-center absolute right-10 text-[#231F6B]/60 dark:text-indigo-200/70 hover:text-[#1A1845] dark:hover:text-white hover:bg-[#231F6B]/10 dark:hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="submit"
                aria-label={lang === 'bn' ? 'খুঁজুন' : 'Submit search'}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center absolute right-1.5 bg-[#231F6B] text-white dark:bg-white dark:text-[#121032] cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}

        {/* Floating Glass Mobile Menu Panel */}
        {mobileOpen && (
          <div
            id="mobile-nav-menu"
            className="md:hidden pointer-events-auto glass-header-panel rounded-3xl mt-2.5 p-2.5"
          >
            <nav className="flex flex-col gap-0.5" aria-label="Mobile navigation">
              <Link
                to="/#templates"
                onClick={() => setMobileOpen(false)}
                aria-current={isTemplatesActive ? 'page' : undefined}
                className={mobileLinkClass(isTemplatesActive)}
              >
                {t.nav.templates}
              </Link>
              <Link
                to="/#services"
                onClick={() => setMobileOpen(false)}
                aria-current={isServicesActive ? 'page' : undefined}
                className={mobileLinkClass(isServicesActive)}
              >
                {t.nav.services}
              </Link>
              <div>
                <button
                  type="button"
                  aria-expanded={mobileMgmtOpen}
                  onClick={() => {
                    const next = !mobileMgmtOpen;
                    setMobileMgmtOpen(next);
                    if (next) void refreshManagementSystems();
                  }}
                  className={`${mobileLinkClass(mobileMgmtOpen)} w-full justify-between cursor-pointer`}
                >
                  <span>{t.nav.managementSystem}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      mobileMgmtOpen ? 'rotate-180 text-[#F25C05]' : 'opacity-70'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {mobileMgmtOpen && (
                  <div className="mt-1 mx-2 mb-2 p-2.5 rounded-2xl bg-[#231F6B]/[0.04] dark:bg-white/[0.05] border border-[#231F6B]/10 dark:border-white/10">
                    {validManagementSystems.length === 0 ? (
                      <div className="py-4 px-2 text-center">
                        <div className="mx-auto w-9 h-9 rounded-xl bg-white/80 dark:bg-white/10 flex items-center justify-center text-[#F25C05]">
                          <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <p className="mt-2 text-xs font-semibold text-[#1A1845] dark:text-white">
                          {t.nav.managementSystemsEmptyTitle}
                        </p>
                        <p className="mt-1 text-[11px] text-[#231F6B]/70 dark:text-indigo-200/75 leading-relaxed">
                          {t.nav.managementSystemsEmptyDesc}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {validManagementSystems.map((sys) => {
                          const dest = getSafeDestinationUrl(sys.destination_url)!;
                          const itemClass =
                            'flex items-start gap-3 p-2.5 rounded-xl hover:bg-white/80 dark:hover:bg-white/10 transition-colors';
                          const itemBody = (
                            <>
                              <div className="w-8 h-8 rounded-lg bg-[#FFF3EC] dark:bg-[#F25C05]/20 flex items-center justify-center text-[#D94E00] dark:text-[#FF8A4C] shrink-0 overflow-hidden">
                                <ManagementSystemIcon
                                  icon={sys.icon}
                                  alt={sys.name}
                                  className="w-4 h-4"
                                  imgClassName="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="text-xs font-semibold text-[#1A1845] dark:text-white truncate">
                                    {sys.name}
                                  </span>
                                  {dest.external && (
                                    <ArrowUpRight
                                      className="w-3 h-3 text-[#231F6B]/50 dark:text-indigo-200/50 shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                                {sys.description && (
                                  <p className="mt-0.5 text-[11px] text-[#231F6B]/65 dark:text-indigo-200/70 line-clamp-2">
                                    {sys.description}
                                  </p>
                                )}
                              </div>
                            </>
                          );
                          if (dest.external) {
                            return (
                              <a
                                key={sys.id}
                                href={dest.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  setMobileMgmtOpen(false);
                                  setMobileOpen(false);
                                }}
                                className={itemClass}
                              >
                                {itemBody}
                              </a>
                            );
                          }
                          return (
                            <Link
                              key={sys.id}
                              to={dest.url}
                              onClick={() => {
                                setMobileMgmtOpen(false);
                                setMobileOpen(false);
                              }}
                              className={itemClass}
                            >
                              {itemBody}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <Link
                to={dashboardHref}
                onClick={() => setMobileOpen(false)}
                aria-current={isDashboardActive ? 'page' : undefined}
                className={mobileLinkClass(isDashboardActive)}
              >
                {t.nav.dashboard}
              </Link>
            </nav>

            <div className="mt-2.5 pt-2.5 border-t border-[#231F6B]/10 dark:border-white/12 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-pressed={theme === 'dark'}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full text-xs font-semibold text-[#1A1845] dark:text-indigo-50 bg-[#231F6B]/[0.06] dark:bg-white/[0.09] border border-[#231F6B]/12 dark:border-white/14 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
                >
                  {theme === 'light' ? (
                    <Moon className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Sun className="w-4 h-4" aria-hidden="true" />
                  )}
                  {themeLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
                  aria-label={lang === 'en' ? 'বাংলায় পরিবর্তন করুন' : 'Switch to English'}
                  className="min-[360px]:hidden inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-full text-xs font-semibold text-[#1A1845] dark:text-indigo-50 bg-[#231F6B]/[0.06] dark:bg-white/[0.09] border border-[#231F6B]/12 dark:border-white/14 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
                >
                  {lang === 'en' ? 'বাংলা' : 'EN'}
                </button>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-full text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-white/16 dark:text-white dark:hover:bg-white/22 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.nav.signOut}
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-full text-xs font-semibold text-white bg-[#231F6B] hover:bg-[#191650] dark:bg-white dark:text-[#121032] dark:hover:bg-indigo-50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F25C05]"
                >
                  {t.nav.signIn}
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
