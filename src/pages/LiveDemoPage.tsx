import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ExternalLink, Minus, Monitor, Plus, ShoppingBag, Smartphone, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, formatBDT, getSafeHttpUrl } from '../lib/api';
import type { TemplateCategory, TemplateItem } from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';

interface DemoProduct {
  id: number;
  name: string;
  name_bn: string;
  group: string;
  price: number;
  spec: string;
  image?: string;
}

const DEMO_CATALOGS: Record<TemplateCategory, { brand: string; tagline: string; groups: string[]; items: DemoProduct[] }> = {
  fashion: {
    brand: 'ATELIER LOOM',
    tagline: 'Tailored silhouettes for everyday urban wardrobes.',
    groups: ['Outerwear', 'Shirts', 'Accessories'],
    items: [
      { id: 1, name: 'Charcoal Wool Blazer', name_bn: 'চারকোল উল ব্লেজার', group: 'Outerwear', price: 6800, spec: 'S / M / L / XL', image: '/src/assets/images/template_fashion_store_1797667002912.jpg' },
      { id: 2, name: 'Ivory Raw Silk Shirt', name_bn: 'আইভরি র সিল্ক শার্ট', group: 'Shirts', price: 3200, spec: 'Relaxed fit', image: '/src/assets/images/template_fashion_store_1797667002912.jpg' },
      { id: 3, name: 'Structured Leather Tote', name_bn: 'লেদার টোট ব্যাগ', group: 'Accessories', price: 7900, spec: 'Full-grain calfskin', image: '/src/assets/images/template_fashion_store_1797667002912.jpg' },
      { id: 4, name: 'Linen Pleated Trousers', name_bn: 'লিনেন প্লিটেড ট্রাউজার', group: 'Outerwear', price: 2950, spec: 'Olive / Stone' },
      { id: 5, name: 'Merino Knit Polo', name_bn: 'মেরিনো নিট পোলো', group: 'Shirts', price: 2450, spec: 'Breathable weave' },
      { id: 6, name: 'Brushed Steel Belt', name_bn: 'ব্রাশড স্টিল বেল্ট', group: 'Accessories', price: 1450, spec: 'Adjustable' },
    ],
  },
  electronics: {
    brand: 'CIRCUIT HAUS',
    tagline: 'Precision audio, wearables, and desk essentials.',
    groups: ['Audio', 'Wearables', 'Power'],
    items: [
      { id: 1, name: 'Studio ANC Headphones', name_bn: 'স্টুডিও এএনসি হেডফোন', group: 'Audio', price: 14500, spec: '40h battery · USB-C', image: '/src/assets/images/template_electronics_store_1797667003147.jpg' },
      { id: 2, name: 'Titanium Field Watch', name_bn: 'টাইটানিয়াম ফিল্ড ওয়াচ', group: 'Wearables', price: 19800, spec: 'Sapphire glass · GPS', image: '/src/assets/images/template_electronics_store_1797667003147.jpg' },
      { id: 3, name: 'Aluminum Desk Speaker', name_bn: 'অ্যালুমিনিয়াম ডেস্ক স্পিকার', group: 'Audio', price: 8900, spec: 'AirPlay & BT 5.3', image: '/src/assets/images/template_electronics_store_1797667003147.jpg' },
      { id: 4, name: 'GaN 100W Fast Charger', name_bn: '১০০ ওয়াট ফাস্ট চার্জার', group: 'Power', price: 3400, spec: '4 ports · PD 3.1' },
      { id: 5, name: 'Braided Thunderbolt Cable', name_bn: 'ব্রেইডেড কেবল', group: 'Power', price: 1650, spec: '2m · 240W rated' },
      { id: 6, name: 'MagSafe Desk Stand', name_bn: 'ডেস্ক চার্জিং স্ট্যান্ড', group: 'Wearables', price: 2800, spec: 'Machined alloy' },
    ],
  },
  grocery: {
    brand: 'HARVEST CRATE',
    tagline: 'Morning-picked produce and artisan pantry staples.',
    groups: ['Pantry', 'Bakery', 'Fresh'],
    items: [
      { id: 1, name: 'Cold-Pressed Olive Oil', name_bn: 'কোল্ড-প্রেসড অলিভ অয়েল', group: 'Pantry', price: 1250, spec: '500 ml glass bottle', image: '/src/assets/images/template_grocery_store_1797667002144.jpg' },
      { id: 2, name: 'Country Sourdough Loaf', name_bn: 'আর্টিসান সাওয়ারডো রুটি', group: 'Bakery', price: 420, spec: 'Fresh baked daily', image: '/src/assets/images/template_grocery_store_1797667002144.jpg' },
      { id: 3, name: 'Raw Sundarban Honey', name_bn: 'সুন্দরবনের প্রাকৃতিক মধু', group: 'Pantry', price: 980, spec: '500 g jar', image: '/src/assets/images/template_grocery_store_1797667002144.jpg' },
      { id: 4, name: 'Heirloom Tomato Crate', name_bn: 'অর্গানিক টমেটো ক্রেট', group: 'Fresh', price: 360, spec: '1 kg pack' },
      { id: 5, name: 'Fresh Basil & Thyme', name_bn: 'তাজা বেসিল ও থাইম', group: 'Fresh', price: 180, spec: '120 g bunch' },
      { id: 6, name: 'Whole Grain Oat Buns', name_bn: 'হোল গ্রেইন ওট বান', group: 'Bakery', price: 290, spec: 'Pack of 4' },
    ],
  },
  cosmetics: {
    brand: 'FLORA APOTHECARY',
    tagline: 'Botanical skincare formulated for daily barrier care.',
    groups: ['Serums', 'Moisturizers', 'Cleansers'],
    items: [
      { id: 1, name: 'Botanical Amber Serum', name_bn: 'বোটানিক্যাল অ্যাম্বার সিরাম', group: 'Serums', price: 1850, spec: '30 ml · Vitamin C', image: '/src/assets/images/template_cosmetics_store_1797667004138.jpg' },
      { id: 2, name: 'Ceramide Barrier Cream', name_bn: 'সেরামাইড ব্যারিয়ার ক্রিম', group: 'Moisturizers', price: 1450, spec: '50 ml · Fragrance-free', image: '/src/assets/images/template_cosmetics_store_1797667004138.jpg' },
      { id: 3, name: 'Gentle Oat Cleanser', name_bn: 'জেন্টল ওট ক্লিনজার', group: 'Cleansers', price: 950, spec: '120 ml · pH 5.5', image: '/src/assets/images/template_cosmetics_store_1797667004138.jpg' },
      { id: 4, name: 'Mineral UV Fluid SPF 50', name_bn: 'মিনারেল সানস্ক্রিন এসপিএফ ৫০', group: 'Moisturizers', price: 1290, spec: '50 ml · Zero cast' },
      { id: 5, name: 'Niacinamide Pore Drops', name_bn: 'নায়াসিনামাইড ড্রপস', group: 'Serums', price: 1150, spec: '30 ml · 5% active' },
      { id: 6, name: 'Chamomile Micellar Gel', name_bn: 'ক্যামোমাইল মাইসেলার জেল', group: 'Cleansers', price: 820, spec: '150 ml · Sensitive' },
    ],
  },
};

export function LiveDemoPage() {
  const { slug } = useParams<{ slug: string }>();
  const { lang, t } = useApp();
  const [template, setTemplate] = useState<TemplateItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [cart, setCart] = useState<Array<{ product: DemoProduct; qty: number }>>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [orderNotice, setOrderNotice] = useState(false);
  const [justAdded, setJustAdded] = useState<number | null>(null);

  useEffect(() => {
    if (!slug) {
      setTemplate(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setTemplate(null);
    apiRequest<{ template: TemplateItem }>(`/api/templates/${encodeURIComponent(slug)}`)
      .then((d) => {
        if (!cancelled) setTemplate(d.template);
      })
      .catch(() => {
        if (!cancelled) setTemplate(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return <div className="min-h-screen bg-[#F7F7FC] dark:bg-[#0E0D26]" />;
  }

  if (!template) {
    return <Navigate to="/" replace />;
  }

  const demoUrl = getSafeHttpUrl(template.live_demo_url);
  if (!demoUrl) {
    return <Navigate to={`/templates/${encodeURIComponent(template.slug)}`} replace />;
  }

  const category: TemplateCategory = template?.category || 'fashion';
  const catalog = DEMO_CATALOGS[category];
  const filteredItems =
    activeGroup === 'all' ? catalog.items : catalog.items.filter((i) => i.group === activeGroup);

  const addToCart = (product: DemoProduct) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [...prev, { product, qty: 1 }];
    });
    setJustAdded(product.id);
    setTimeout(() => setJustAdded(null), 900);
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.product.id === productId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const totalItems = cart.reduce((s, c) => s + c.qty, 0);
  const subtotal = cart.reduce((s, c) => s + c.product.price * c.qty, 0);
  const shipping = subtotal > 0 ? 60 : 0;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col">
      {/* Preview Toolbar */}
      <div className="sticky top-0 z-50 bg-[#231F6B] text-white border-b border-white/10 px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to={slug ? `/templates/${slug}` : '/'}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-100 hover:text-white whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t.demo.backToTemplate}
            </Link>
            <span className="hidden sm:inline text-xs text-indigo-200/80 truncate">
              {t.demo.previewBanner} · {template ? (lang === 'bn' ? template.name_bn : template.name_en) : catalog.brand}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center bg-white/10 rounded-md p-0.5">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  viewport === 'desktop' ? 'bg-white text-[#231F6B]' : 'text-indigo-100 hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                {t.demo.desktop}
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  viewport === 'mobile' ? 'bg-white text-[#231F6B]' : 'text-indigo-100 hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                {t.demo.mobile}
              </button>
            </div>

            <a
              href={demoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white/15 hover:bg-white/25 text-white rounded-md whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t.catalog.liveDemo}
            </a>

            <Link
              to={slug ? `/checkout?template=${encodeURIComponent(slug)}&pkg=setup` : '/'}
              className="px-3 py-1.5 text-xs font-semibold bg-[#F25C05] hover:bg-[#D94E00] text-white rounded-md whitespace-nowrap"
            >
              {t.demo.buyTemplate}
            </Link>
          </div>
        </div>
      </div>

      {/* Storefront Preview Frame */}
      <div className="flex-1 py-6 px-3 sm:px-6 flex justify-center">
        <div
          className={`w-full bg-white text-slate-900 border border-slate-200 rounded-xl shadow-sm overflow-hidden transition-all duration-200 ${
            viewport === 'mobile' ? 'max-w-[390px]' : 'max-w-6xl'
          }`}
        >
          {/* Demo Storefront Header */}
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <span className="text-sm sm:text-base font-bold tracking-wider whitespace-nowrap">
              {catalog.brand}
            </span>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {t.demo.cart} ({totalItems})
            </button>
          </div>

          {/* Demo Hero */}
          <div className="px-5 sm:px-8 py-8 sm:py-10 border-b border-slate-100 bg-slate-50">
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {catalog.brand}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 max-w-lg">{catalog.tagline}</p>

            {/* Sub-collection tabs */}
            <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveGroup('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  activeGroup === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
                }`}
              >
                {t.demo.allItems}
              </button>
              {catalog.groups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setActiveGroup(grp)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    activeGroup === grp
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>
          </div>

          {/* Demo Product Grid */}
          <div
            className={`p-5 sm:p-8 grid gap-6 ${
              viewport === 'mobile'
                ? 'grid-cols-1'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {filteredItems.map((item) => {
              const label = lang === 'bn' ? item.name_bn : item.name;
              const isAdded = justAdded === item.id;
              return (
                <article
                  key={item.id}
                  className="flex flex-col border border-slate-200 rounded-lg overflow-hidden bg-white"
                >
                  {item.image ? (
                    <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                      <ImageWithFallback
                        src={item.image}
                        alt={label}
                        fallbackTitle={label}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="aspect-[4/3] bg-slate-100 flex flex-col items-center justify-center p-6 text-center">
                      <span className="text-[11px] font-medium text-slate-500">
                        {item.group}
                      </span>
                      <span className="mt-1 text-base font-semibold text-slate-800">
                        {label}
                      </span>
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        {item.group} · {item.spec}
                      </p>
                      <h2 className="mt-1 text-sm font-semibold text-slate-900">{label}</h2>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {formatBDT(item.price, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(item)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          isAdded
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-900 text-white hover:bg-slate-700'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            {t.demo.added}
                          </>
                        ) : (
                          t.demo.addToCart
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>

      {/* Slide-over Cart Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close cart"
            onClick={() => setDrawerOpen(false)}
            className="flex-1 bg-black/40 cursor-pointer"
          />
          <div className="w-full max-w-sm bg-white text-slate-900 h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {t.demo.cart} ({totalItems})
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-md hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {orderNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {t.demo.demoOrderSuccess}
                </div>
              )}

              {cart.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-12">{t.demo.emptyCart}</p>
              ) : (
                cart.map(({ product, qty }) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {lang === 'bn' ? product.name_bn : product.name}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        {formatBDT(product.price, lang)}
                      </p>
                    </div>
                    <div className="flex items-center border border-slate-200 rounded-md shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, -1)}
                        className="p-1.5 hover:bg-slate-100 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums">{qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(product.id, 1)}
                        className="p-1.5 hover:bg-slate-100 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-5 border-t border-slate-200 space-y-3 bg-slate-50">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>{t.demo.subtotal}</span>
                  <span className="font-mono tabular-nums">{formatBDT(subtotal, lang)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>{t.demo.shipping}</span>
                  <span className="font-mono tabular-nums">{formatBDT(shipping, lang)}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold pt-2 border-t border-slate-200">
                  <span>{t.demo.total}</span>
                  <span className="font-mono tabular-nums">{formatBDT(subtotal + shipping, lang)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOrderNotice(true);
                    setCart([]);
                  }}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
                >
                  {t.demo.placeDemoOrder}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
