import JSZip from 'jszip';

export interface ZipOrderContext {
  orderCode: string;
  licenseKey: string;
  buyerName: string;
  buyerEmail: string;
  packageType: 'code' | 'setup';
  template: {
    slug: string;
    name_en: string;
    name_bn: string;
    category: string;
    tagline_en: string;
    tech_stack: string[];
    features_en: string[];
    accent_color: string;
  };
}

const SAMPLE_PRODUCTS: Record<string, Array<{ id: number; name: string; price: number; sku: string }>> = {
  fashion: [
    { id: 1, name: 'Tailored Charcoal Wool Blazer', price: 6800, sku: 'AL-BLZ-01' },
    { id: 2, name: 'Ivory Raw Silk Shirt', price: 3200, sku: 'AL-SHT-02' },
    { id: 3, name: 'Structured Calfskin Top-Handle Bag', price: 7900, sku: 'AL-BAG-03' },
    { id: 4, name: 'Pleated Linen Wide Trousers', price: 2950, sku: 'AL-TRS-04' },
  ],
  electronics: [
    { id: 1, name: 'Studio Wireless ANC Headphones', price: 14500, sku: 'CH-AUD-01' },
    { id: 2, name: 'Titanium Series Field Smartwatch', price: 19800, sku: 'CH-WTC-02' },
    { id: 3, name: 'Anodized Aluminum Desk Speaker', price: 8900, sku: 'CH-SPK-03' },
    { id: 4, name: 'GaN 100W Multi-Port Charger', price: 3400, sku: 'CH-CHG-04' },
  ],
  grocery: [
    { id: 1, name: 'Cold-Pressed Extra Virgin Olive Oil (500ml)', price: 1250, sku: 'HC-OIL-01' },
    { id: 2, name: 'Artisan Country Sourdough Loaf', price: 420, sku: 'HC-BRD-02' },
    { id: 3, name: 'Raw Sundarban Forest Honey (500g)', price: 980, sku: 'HC-HNY-03' },
    { id: 4, name: 'Heirloom Tomato & Herb Crate (1kg)', price: 360, sku: 'HC-PRD-04' },
  ],
  cosmetics: [
    { id: 1, name: 'Botanical Repair Amber Serum (30ml)', price: 1850, sku: 'FA-SRM-01' },
    { id: 2, name: 'Ceramide Barrier Moisture Cream (50ml)', price: 1450, sku: 'FA-CRM-02' },
    { id: 3, name: 'Gentle Oat Amino Cleanser (120ml)', price: 950, sku: 'FA-CLN-03' },
    { id: 4, name: 'Daily Mineral UV Fluid SPF 50', price: 1290, sku: 'FA-SPF-04' },
  ],
};

export async function generateTemplateZip(ctx: ZipOrderContext): Promise<Buffer> {
  const zip = new JSZip();
  const safeFolder = `webkino-${ctx.template.slug.replace(/[^a-z0-9-]/gi, '').toLowerCase()}`;
  const root = zip.folder(safeFolder)!;

  const products = SAMPLE_PRODUCTS[ctx.template.category] || SAMPLE_PRODUCTS.fashion;
  const issuedDate = new Date().toISOString().split('T')[0];

  root.file(
    'LICENSE.txt',
    [
      'WebKino Commercial Storefront License',
      '====================================',
      '',
      `Order Code:   ${ctx.orderCode}`,
      `License Key:  ${ctx.licenseKey}`,
      `Template:     ${ctx.template.name_en} (${ctx.template.slug})`,
      `Package:      ${ctx.packageType === 'setup' ? 'Source Code + Complete Setup' : 'Source Code Only'}`,
      `Licensed To:  ${ctx.buyerName} <${ctx.buyerEmail}>`,
      `Issued Date:  ${issuedDate}`,
      '',
      'Usage Rights:',
      '- Valid for one commercial online storefront domain.',
      '- Full modification and self-hosting rights included.',
      '- Redistribution or resale of the raw template package is prohibited.',
      '',
      'Support: https://webkino.shop/dashboard',
    ].join('\n')
  );

  root.file(
    'README.md',
    [
      `# ${ctx.template.name_en} — E-Commerce Storefront`,
      '',
      `${ctx.template.tagline_en}`,
      '',
      `> Licensed under WebKino Order **${ctx.orderCode}** (Key: \`${ctx.licenseKey}\`)`,
      '',
      '## Quick Start',
      '',
      '```bash',
      'npm install',
      'npm run dev',
      '```',
      '',
      '## Included Features',
      ...ctx.template.features_en.map((f) => `- ${f}`),
      '',
      '## Stack',
      ctx.template.tech_stack.join(' · '),
      '',
      '## Free Deployment (Netlify)',
      '1. Push this folder to a GitHub repository.',
      '2. Import the repository into Netlify.',
      '3. Set Build Command to `npm run build` and Publish Directory to `dist`.',
      '4. Connect your custom domain under Domain Management.',
    ].join('\n')
  );

  root.file(
    'package.json',
    JSON.stringify(
      {
        name: safeFolder,
        version: '1.0.0',
        private: true,
        type: 'module',
        scripts: {
          dev: 'vite --port=3000',
          build: 'vite build',
          preview: 'vite preview',
        },
        dependencies: {
          react: '^19.0.0',
          'react-dom': '^19.0.0',
        },
        devDependencies: {
          '@vitejs/plugin-react': '^5.0.0',
          tailwindcss: '^4.0.0',
          vite: '^7.0.0',
        },
      },
      null,
      2
    )
  );

  root.file(
    'netlify.toml',
    [
      '[build]',
      '  command = "npm run build"',
      '  publish = "dist"',
      '',
      '[[redirects]]',
      '  from = "/*"',
      '  to = "/index.html"',
      '  status = 200',
    ].join('\n')
  );

  root.file(
    'index.html',
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${ctx.template.name_en} — Storefront</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`
  );

  const src = root.folder('src')!;
  src.file(
    'store.config.json',
    JSON.stringify(
      {
        storeName: ctx.template.name_en,
        currency: 'BDT',
        symbol: '৳',
        shippingInsideDhaka: 60,
        shippingOutsideDhaka: 120,
        accentColor: ctx.template.accent_color,
        licenseKey: ctx.licenseKey,
        paymentMethods: ['COD', 'bKash', 'Nagad'],
      },
      null,
      2
    )
  );

  src.file('products.json', JSON.stringify(products, null, 2));

  src.file(
    'main.jsx',
    `import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(<App />);
`
  );

  src.file(
    'index.css',
    `@import "tailwindcss";
body {
  font-family: system-ui, -apple-system, sans-serif;
  background: #f8fafc;
  color: #0f172a;
}
`
  );

  src.file(
    'App.jsx',
    `import { useState } from 'react';
import products from './products.json';
import config from './store.config.json';

export default function App() {
  const [cart, setCart] = useState([]);

  const addToCart = (item) => {
    setCart((prev) => {
      const existing = prev.find((p) => p.id === item.id);
      if (existing) {
        return prev.map((p) => (p.id === item.id ? { ...p, qty: p.qty + 1 } : p));
      }
      return [...prev, { ...item, qty: 1 }];
    });
  };

  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">{config.storeName}</h1>
        <span className="text-sm font-medium">Cart ({cart.reduce((s, i) => s + i.qty, 0)}) · {config.symbol}{total}</span>
      </header>
      <main className="max-w-5xl mx-auto px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {products.map((p) => (
          <article key={p.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">{p.sku}</p>
              <h2 className="mt-1 font-semibold">{p.name}</h2>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold">{config.symbol}{p.price}</span>
              <button
                onClick={() => addToCart(p)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-700"
              >
                Add
              </button>
            </div>
          </article>
        ))}
      </main>
    </div>
  );
}
`
  );

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
