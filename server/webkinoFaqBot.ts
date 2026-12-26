import type { ChatbotContextSnapshot, ChatbotLiveTemplate } from './webkinoChatbot.js';

type ReplyLang = 'en' | 'bn';

interface FaqRule {
  id: string;
  keywords: Array<{ term: string; weight: number }>;
  reply: (lang: ReplyLang, ctx: ChatbotContextSnapshot, waUrl: string) => string;
}

function detectReplyLang(_message: string, _preferredLang?: 'en' | 'bn'): ReplyLang {
  // Always reply in natural Bengali script while understanding Bengali, Banglish, and English queries.
  return 'bn';
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTemplateList(templates: ChatbotLiveTemplate[], lang: ReplyLang, waUrl: string): string {
  if (templates.length === 0) {
    return lang === 'bn'
      ? `এই মুহূর্তে লাইভ ক্যাটালগে কোনো রেডিমেড টেমপ্লেট তালিকাভুক্ত নেই। তবে আপনি কাস্টম ই-কমার্স ওয়েবসাইট বা ম্যানেজমেন্ট সিস্টেমের জন্য সরাসরি WhatsApp-এ আমাদের সাথে কথা বলতে পারেন:\n${waUrl}`
      : `There are no live templates listed in the catalog right now. For a custom e-commerce website or management system, message us on WhatsApp:\n${waUrl}`;
  }
  const items = templates.slice(0, 8).map((tpl) => {
    const name = lang === 'bn' ? `${tpl.name_bn} (${tpl.name_en})` : tpl.name_en;
    const demo = tpl.live_demo_url ? ` | Demo: ${tpl.live_demo_url}` : '';
    return `- ${name} — ৳${tpl.price_setup} (${lang === 'bn' ? 'সোর্স কোড + ফুল সেটআপ' : 'Source Code + Full Setup'})\n  https://webkino.site/templates/${tpl.slug}${demo}`;
  });
  return lang === 'bn'
    ? `বর্তমানে WebKino-তে উপলব্ধ ই-কমার্স টেমপ্লেটগুলো (প্রতিটিতেই এক খরচে সোর্স কোড + ফুল সেটআপ, ফ্রি হোস্টিং সেটআপ ও ৬ মাসের সাপোর্ট):\n${items.join('\n')}`
    : `Currently available e-commerce templates on WebKino (one single price includes source code + full setup, free hosting setup & 6-month support):\n${items.join('\n')}`;
}

function getStudentSystemUrl(ctx: ChatbotContextSnapshot): string {
  const sys = ctx.managementSystems.find((s) => /student/i.test(s.name));
  return sys?.destination_url || '';
}

function formatManagementSystems(ctx: ChatbotContextSnapshot, _lang: ReplyLang, waUrl: string): string {
  if (ctx.managementSystems.length === 0) {
    return `এই মুহূর্তে ওয়েবসাইটে কোনো রেডিমেড ম্যানেজমেন্ট সিস্টেম যুক্ত নেই। কাস্টম সিস্টেমের জন্য WhatsApp-এ জানান: ${waUrl}`;
  }

  const list = ctx.managementSystems
    .slice(0, 8)
    .map((s) => {
      const isStudent = /student/i.test(s.name);
      const shortNote = isStudent
        ? 'কোচিং সেন্টার ও প্রাইভেট টিউটরদের জন্য সহজ ওয়েব-ভিত্তিক সিস্টেম—শিক্ষার্থী, ব্যাচ, ফি, বকেয়া ও আয়-ব্যয়ের হিসাব এক ড্যাশবোর্ডে। ১৫ দিন সম্পূর্ণ ফ্রি ট্রায়াল (প্ল্যান শুরু ৳99/মাস)।'
        : s.description || '';
      const line = `- ${s.name}${shortNote ? ` — ${shortNote}` : ''}`;
      return s.destination_url ? `${line}\n  ${s.destination_url}` : line;
    })
    .join('\n');

  return `আমাদের ওয়েবসাইটে এখন এই ম্যানেজমেন্ট সিস্টেমটি আছে:\n${list}\n\nফিচার বা প্রাইসিং প্ল্যান জানতে চাইলে বলুন!`;
}

const FAQ_RULES: FaqRule[] = [
  {
    id: 'greeting',
    keywords: [
      { term: 'hi', weight: 4 },
      { term: 'hello', weight: 4 },
      { term: 'hey', weight: 3 },
      { term: 'salam', weight: 5 },
      { term: 'assalamu alaikum', weight: 6 },
      { term: 'হাই', weight: 4 },
      { term: 'হ্যালো', weight: 4 },
      { term: 'সালাম', weight: 5 },
      { term: 'আসসালামু আলাইকুম', weight: 6 },
      { term: 'কেমন আছেন', weight: 4 },
      { term: 'kemon achen', weight: 4 },
    ],
    reply: () =>
      'হ্যালো! বলুন, কীভাবে সাহায্য করতে পারি? ই-কমার্স ওয়েবসাইট নাকি ম্যানেজমেন্ট সিস্টেম খুঁজছেন?',
  },
  {
    id: 'about_webkino',
    keywords: [
      { term: 'webkino ki', weight: 8 },
      { term: 'web kino ki', weight: 8 },
      { term: 'what is webkino', weight: 8 },
      { term: 'what is web kino', weight: 8 },
      { term: 'about webkino', weight: 7 },
      { term: 'webkino সম্পর্কে', weight: 8 },
      { term: 'webkino কী', weight: 8 },
      { term: 'trusted', weight: 5 },
      { term: 'বিশ্বস্ত', weight: 5 },
      { term: 'bangladesh', weight: 4 },
      { term: 'বাংলাদেশ', weight: 4 },
      { term: 'ki ki service', weight: 7 },
      { term: 'কী কী সার্ভিস', weight: 7 },
      { term: 'services', weight: 4 },
      { term: 'সার্ভিস', weight: 3 },
      { term: 'who are you', weight: 5 },
    ],
    reply: () =>
      'আমরা ই-কমার্স ওয়েবসাইট, ম্যানেজমেন্ট সিস্টেম ও কাস্টম ওয়েব অ্যাপ তৈরি ও সেটআপ করে দিই—এক খরচেই, ২৪ ঘণ্টায় ডেলিভারি আর ৬ মাসের সাপোর্টসহ। কোনোটা সম্পর্কে জানতে চান?',
  },
  {
    id: 'one_price_pricing',
    keywords: [
      { term: 'price', weight: 5 },
      { term: 'pricing', weight: 5 },
      { term: 'cost', weight: 5 },
      { term: 'dam', weight: 5 },
      { term: 'taka', weight: 5 },
      { term: 'koto', weight: 4 },
      { term: 'fixed', weight: 5 },
      { term: 'ek khoroche', weight: 7 },
      { term: 'eki khoroche', weight: 7 },
      { term: 'ek khoroch', weight: 7 },
      { term: 'one price', weight: 7 },
      { term: 'দাম', weight: 5 },
      { term: 'কত টাকা', weight: 6 },
      { term: 'খরচ', weight: 4 },
      { term: 'এক খরচে', weight: 7 },
      { term: 'একই খরচে', weight: 7 },
      { term: 'প্যাকেজ', weight: 4 },
      { term: 'package', weight: 4 },
      { term: 'setup fee', weight: 6 },
      { term: 'hidden charge', weight: 6 },
      { term: 'template', weight: 4 },
      { term: 'টেমপ্লেট', weight: 4 },
      { term: 'list', weight: 2 },
    ],
    reply: (lang, ctx, waUrl) => {
      const list = formatTemplateList(ctx.templates, lang, waUrl);
      const policy =
        lang === 'bn'
          ? 'আমাদের প্রতিটি প্যাকেজে সোর্স কোড + সম্পূর্ণ সেটআপ (ই-কমার্স ও ম্যানেজমেন্ট সিস্টেম) একই খরচে অন্তর্ভুক্ত—আলাদা কোনো সেটআপ চার্জ নেই! শুধু ডোমেইন খরচ আপনার নিজের (হোস্টিং সেটআপ ফ্রি)।'
          : 'Every package includes source code + complete setup together for one single price—no separate setup fee! Only the domain cost is the customer\'s own (hosting setup is free).';
      const custom =
        lang === 'bn'
          ? 'কাস্টম ওয়েবসাইটের দাম ডিজাইন ও ফিচারের ওপর নির্ভর করে।'
          : 'Custom development pricing depends on design, features, and requirements.';
      return `${policy}\n\n${list}\n\n${custom}`;
    },
  },
  {
    id: 'domain_hosting',
    keywords: [
      { term: 'domain', weight: 7 },
      { term: 'hosting', weight: 7 },
      { term: 'free hosting', weight: 8 },
      { term: 'ssl', weight: 6 },
      { term: 'https', weight: 6 },
      { term: 'ডোমেইন', weight: 7 },
      { term: 'হোস্টিং', weight: 7 },
      { term: 'ফ্রি হোস্টিং', weight: 8 },
      { term: 'সার্ভার', weight: 4 },
      { term: 'server', weight: 4 },
      { term: 'dns', weight: 5 },
      { term: 'free te', weight: 6 },
      { term: 'add kore', weight: 5 },
    ],
    reply: () =>
      'ডোমেইন খরচটা আপনার নিজের—আমরা ডোমেইন বিক্রি করি না, তবে আপনার কেনা ডোমেইনটি ওয়েবসাইটের সাথে ফ্রিতে যুক্ত করে SSL সেট করে দিই। হোস্টিং সেটআপও সম্পূর্ণ ফ্রি।',
  },
  {
    id: 'delivery_time',
    keywords: [
      { term: 'delivery', weight: 7 },
      { term: 'time', weight: 3 },
      { term: '24 hour', weight: 8 },
      { term: '24h', weight: 7 },
      { term: 'koto din', weight: 7 },
      { term: 'koto ghonta', weight: 7 },
      { term: 'somoy', weight: 5 },
      { term: 'shomoy', weight: 5 },
      { term: 'how long', weight: 6 },
      { term: 'how fast', weight: 6 },
      { term: 'when will i get', weight: 6 },
      { term: 'ডেলিভারি', weight: 7 },
      { term: 'কতদিন', weight: 6 },
      { term: 'কত সময়', weight: 7 },
      { term: '২৪ ঘণ্টা', weight: 8 },
      { term: 'কখন পাব', weight: 6 },
    ],
    reply: () =>
      'পেমেন্ট ভেরিফাই হওয়ার ২৪ ঘণ্টার মধ্যেই ওয়েবসাইট পুরো সেটআপ করে ডেলিভারি দিয়ে দিই। শুধু বড় কাস্টম প্রজেক্ট হলে সময় একটু আলাদা হতে পারে।',
  },
  {
    id: 'support_maintenance',
    keywords: [
      { term: 'support', weight: 6 },
      { term: '6 month', weight: 8 },
      { term: 'six month', weight: 8 },
      { term: 'maintenance', weight: 6 },
      { term: 'warranty', weight: 6 },
      { term: 'somossa', weight: 6 },
      { term: 'issue', weight: 5 },
      { term: 'problem', weight: 5 },
      { term: 'bug', weight: 5 },
      { term: 'future update', weight: 6 },
      { term: 'update', weight: 4 },
      { term: 'সাপোর্ট', weight: 6 },
      { term: '৬ মাস', weight: 8 },
      { term: 'সমস্যা', weight: 6 },
      { term: 'মেন্টেন্যান্স', weight: 6 },
      { term: 'আপডেট', weight: 4 },
    ],
    reply: (_lang, _ctx, waUrl) =>
      `হ্যাঁ, প্রতিটি প্রোডাক্টের সাথেই ৬ মাসের ফ্রি সাপোর্ট পাবেন—সমস্যা হলে ড্যাশবোর্ড টিকিট বা সরাসরি WhatsApp-এ (${waUrl}) জানালেই হবে।`,
  },
  {
    id: 'management_system',
    keywords: [
      { term: 'management', weight: 7 },
      { term: 'management system', weight: 9 },
      { term: 'student management', weight: 10 },
      { term: 'student', weight: 7 },
      { term: 'coaching', weight: 8 },
      { term: 'teacher', weight: 7 },
      { term: 'tutor', weight: 8 },
      { term: 'batch', weight: 6 },
      { term: 'স্টুডেন্ট', weight: 8 },
      { term: 'কোচিং', weight: 8 },
      { term: 'টিউটর', weight: 8 },
      { term: 'শিক্ষক', weight: 7 },
      { term: 'ছাত্র', weight: 7 },
      { term: 'ম্যানেজমেন্ট', weight: 7 },
      { term: 'ম্যানেজমেন্ট সিস্টেম', weight: 9 },
      { term: 'সিস্টেম', weight: 4 },
    ],
    reply: (lang, ctx, waUrl) => formatManagementSystems(ctx, lang, waUrl),
  },
  {
    id: 'student_management_pricing',
    keywords: [
      { term: 'student price', weight: 12 },
      { term: 'student management price', weight: 14 },
      { term: 'student management dam', weight: 14 },
      { term: 'coaching software price', weight: 14 },
      { term: 'free trial', weight: 12 },
      { term: 'trial', weight: 9 },
      { term: 'ট্রায়াল', weight: 11 },
      { term: 'ট্রায়াল', weight: 11 },
      { term: 'ফ্রি ট্রায়াল', weight: 12 },
      { term: 'ফ্রি ট্রায়াল', weight: 12 },
      { term: 'সাবস্ক্রিপশন', weight: 10 },
      { term: 'প্ল্যান', weight: 10 },
      { term: 'subscription', weight: 10 },
      { term: '99', weight: 8 },
      { term: '299', weight: 8 },
      { term: '699', weight: 8 },
      { term: 'মাসিক ফি প্ল্যান', weight: 12 },
    ],
    reply: (_lang, ctx, waUrl) => {
      const url = getStudentSystemUrl(ctx);
      return `Student Management System-এর ফ্রি ট্রায়াল ও প্রাইসিং প্ল্যান:\n- ফ্রি ট্রায়াল: ১৫ দিন সম্পূর্ণ ফ্রি (প্রথম লগইনেই চালু, সর্বোচ্চ ৫০ জন শিক্ষার্থী)\n- স্টার্টিং প্যাকেজ: ৳99 / ১ মাস (৩০ দিন) — সর্বোচ্চ ১০০ জন শিক্ষার্থী\n- ফুল অ্যাক্সেস (Most Popular): ৳299 / ৬ মাস (১৮০ দিন) — সর্বোচ্চ ২৫০ জন শিক্ষার্থী\n- আনলিমিটেড বার্ষিক: ৳699 / ১২ মাস (৩৬৫ দিন) — আনলিমিটেড শিক্ষার্থী${url ? `\n\nশুরু করুন: ${url}` : ''}\nপ্রয়োজনে WhatsApp: ${waUrl}`;
    },
  },
  {
    id: 'student_management_features',
    keywords: [
      { term: 'student feature', weight: 13 },
      { term: 'student management feature', weight: 15 },
      { term: 'student management detail', weight: 14 },
      { term: 'due list', weight: 10 },
      { term: 'receipt', weight: 9 },
      { term: 'partial payment', weight: 10 },
      { term: 'বকেয়া', weight: 10 },
      { term: 'বকেয়া', weight: 10 },
      { term: 'রশিদ', weight: 10 },
      { term: 'আংশিক পেমেন্ট', weight: 11 },
      { term: 'আয়-ব্যয়', weight: 10 },
      { term: 'আয়-ব্যয়', weight: 10 },
      { term: 'ব্যাচ', weight: 8 },
      { term: 'স্টুডেন্ট ফিচার', weight: 13 },
      { term: 'স্টুডেন্ট ম্যানেজমেন্ট বিস্তারিত', weight: 15 },
    ],
    reply: (_lang, ctx) => {
      const url = getStudentSystemUrl(ctx);
      return `Student Management System-এর মূল ফিচারসমূহ (কোচিং ও প্রাইভেট টিউটরদের জন্য):\n- শিক্ষার্থী ব্যবস্থাপনা (অটো স্টুডেন্ট আইডি, ব্যাচ, ছবি আপলোড সর্বোচ্চ ১ MB, ঐচ্ছিক অভিভাবকের নম্বর ও ঠিকানা)\n- ক্লাস ও বিষয়ভিত্তিক ব্যাচ পরিচালনা\n- মাসিক ও আংশিক ফি ট্র্যাকিং (পুরোনো হিস্ট্রিসহ)\n- রিয়েল-টাইম বকেয়া ফি (Due) তালিকা ও দ্রুত Paid মার্ক\n- প্রিন্টযোগ্য রশিদ ও মাসিক আয়-ব্যয়ের ওভারভিউ\n- এক ক্লিকে বাংলা | EN ভাষা পরিবর্তন\n- Google ও Email/Password লগইন, প্রতিটি কোচিং-এর ডেটা আলাদা ও সুরক্ষিত\n\nপ্ল্যান: ১৫ দিন ফ্রি ট্রায়াল (৫০ জন), ৳99/১ মাস, ৳299/৬ মাস, ৳699/১২ মাস (আনলিমিটেড)।${url ? `\nলিংক: ${url}` : ''}`;
    },
  },
  {
    id: 'ecommerce_features',
    keywords: [
      { term: 'ecommerce website', weight: 10 },
      { term: 'e-commerce website', weight: 10 },
      { term: 'ecommerce', weight: 7 },
      { term: 'e-commerce', weight: 7 },
      { term: 'online store', weight: 7 },
      { term: 'online shop', weight: 7 },
      { term: 'feature', weight: 5 },
      { term: 'features', weight: 5 },
      { term: 'admin panel', weight: 7 },
      { term: 'cart', weight: 5 },
      { term: 'variant', weight: 5 },
      { term: 'tracking', weight: 5 },
      { term: 'product add', weight: 7 },
      { term: 'delivery charge', weight: 7 },
      { term: 'gateway', weight: 6 },
      { term: 'ই-কমার্স ওয়েবসাইট', weight: 10 },
      { term: 'ইকমার্স ওয়েবসাইট', weight: 10 },
      { term: 'ই-কমার্স', weight: 7 },
      { term: 'ইকমার্স', weight: 7 },
      { term: 'ফিচার', weight: 5 },
      { term: 'অ্যাডমিন প্যানেল', weight: 7 },
      { term: 'পণ্য অ্যাড', weight: 7 },
      { term: 'ডেলিভারি চার্জ', weight: 7 },
    ],
    reply: (_lang, _ctx, waUrl) =>
      `ই-কমার্স ওয়েবসাইটে যা যা পাবেন:\n- সহজ Admin Panel (পণ্য যোগ/এডিট, ক্যাটেগরি, স্টক, কুপন, ডেলিভারি চার্জ)\n- Cart, Checkout, Order Tracking ও ইনভয়েস\n- Cash on Delivery, bKash/Nagad পেমেন্ট সাপোর্ট\n- এক খরচেই সোর্স কোড + ফুল সেটআপ, ফ্রি হোস্টিং, ২৪ ঘণ্টায় ডেলিভারি ও ৬ মাসের সাপোর্ট (শুধু ডোমেইন খরচ আপনার নিজের)\n\nআর একটি কথা—আপনার ওয়েবসাইটে কি একটা চ্যাটবটও যুক্ত করতে চান? তাহলে আপনি অনলাইনে না থাকলেও চ্যাটবট নিজেই আপনার কাস্টমারদের সাথে কথা বলবে।\n\nঅর্ডার করতে চাইলে বা বিস্তারিত জানতে WhatsApp: ${waUrl}`,
  },
  {
    id: 'chatbot_addon',
    keywords: [
      { term: 'chatbot', weight: 8 },
      { term: 'chat bot', weight: 8 },
      { term: 'চ্যাটবট', weight: 8 },
      { term: 'ai chat', weight: 7 },
      { term: 'auto reply', weight: 7 },
      { term: 'bot add', weight: 8 },
      { term: 'chatbot lagbe', weight: 9 },
      { term: 'চ্যাটবট লাগবে', weight: 9 },
    ],
    reply: (_lang, _ctx, waUrl) =>
      `দারুণ সিদ্ধান্ত! ওয়েবসাইটে চ্যাটবট যুক্ত করলে আপনি অনলাইনে না থাকলেও কাস্টমাররা ২৪ ঘণ্টা উত্তর পাবে। আপনার চাহিদা অনুযায়ী চ্যাটবট সেটআপ ও খরচ জানতে WhatsApp-এ নক দিন: ${waUrl}`,
  },
  {
    id: 'payment_checkout',
    keywords: [
      { term: 'payment', weight: 6 },
      { term: 'pay', weight: 4 },
      { term: 'bkash', weight: 7 },
      { term: 'nagad', weight: 7 },
      { term: 'trxid', weight: 7 },
      { term: 'installment', weight: 7 },
      { term: 'kisti', weight: 7 },
      { term: 'after payment', weight: 7 },
      { term: 'checkout', weight: 5 },
      { term: 'পেমেন্ট', weight: 6 },
      { term: 'বিকাশ', weight: 7 },
      { term: 'নগদ', weight: 7 },
      { term: 'কিস্তি', weight: 7 },
      { term: 'কিভাবে টাকা', weight: 6 },
      { term: 'পেমেন্ট করার পর', weight: 7 },
    ],
    reply: (lang, _ctx, waUrl) =>
      lang === 'bn'
        ? `পেমেন্ট ও অর্ডার প্রক্রিয়া খুবই সহজ:\n1. পছন্দের টেমপ্লেট বেছে Checkout পেজে যান।\n2. bKash বা Nagad (Personal)-এ সেন্ড মানি করে আপনার Sender Number ও TrxID জমা দিন।\n3. পেমেন্ট ভেরিফিকেশনের পর ২৪ ঘণ্টার মধ্যে আপনার ড্যাশবোর্ডে লাইসেন্স কী ও ZIP ডাউনলোড আনলক হবে এবং সম্পূর্ণ সেটআপ করে দেওয়া হবে।\n\nকিস্তিতে পেমেন্ট নির্দিষ্ট প্রজেক্ট ও পলিসির ওপর নির্ভর করে—বিস্তারিত জানতে WhatsApp-এ যোগাযোগ করুন: ${waUrl}`
        : `Payment & order process is simple:\n1. Select your template and go to the Checkout page.\n2. Send Money via bKash or Nagad (Personal) and submit your sender number and TrxID.\n3. After verification, your license key and ZIP download unlock in your dashboard, and full setup is delivered within 24 hours.\n\nInstallment availability depends on the project and policy—contact us on WhatsApp for details: ${waUrl}`,
  },
  {
    id: 'demo_preview',
    keywords: [
      { term: 'demo', weight: 7 },
      { term: 'live demo', weight: 8 },
      { term: 'preview', weight: 6 },
      { term: 'sample', weight: 5 },
      { term: 'ডেমো', weight: 7 },
      { term: 'লাইভ ডেমো', weight: 8 },
      { term: 'প্রিভিউ', weight: 6 },
    ],
    reply: (lang, ctx, waUrl) => {
      const demos = ctx.templates
        .filter((t) => Boolean(t.live_demo_url))
        .slice(0, 6)
        .map((t) => `- ${lang === 'bn' ? t.name_bn : t.name_en}: ${t.live_demo_url}`)
        .join('\n');
      if (demos) {
        return lang === 'bn'
          ? `আমাদের উপলব্ধ Live Demo লিংকগুলো দেখে নিন:\n${demos}\n\nকোনটি আপনার ব্যবসার জন্য পছন্দ হচ্ছে জানালে অর্ডার বা সেটআপে সাহায্য করতে পারব!`
          : `Here are our available Live Demo links:\n${demos}\n\nLet us know which one fits your business best!`;
      }
      return lang === 'bn'
        ? `নির্দিষ্ট ওয়েবসাইটের Live Demo লিংক দেখতে WhatsApp-এ আমাদের টিমকে মেসেজ করুন:\n${waUrl}`
        : `Please message our team on WhatsApp to get the latest Live Demo links:\n${waUrl}`;
    },
  },
  {
    id: 'custom_dev_design',
    keywords: [
      { term: 'custom', weight: 6 },
      { term: 'customize', weight: 6 },
      { term: 'design', weight: 5 },
      { term: 'color', weight: 5 },
      { term: 'colour', weight: 5 },
      { term: 'responsive', weight: 6 },
      { term: 'mobile', weight: 5 },
      { term: 'idea', weight: 5 },
      { term: 'change design', weight: 7 },
      { term: 'কাস্টম', weight: 6 },
      { term: 'ডিজাইন', weight: 5 },
      { term: 'রং', weight: 4 },
      { term: 'মোবাইল', weight: 5 },
      { term: 'আইডিয়া', weight: 5 },
      { term: 'পরিবর্তন', weight: 4 },
    ],
    reply: (lang, _ctx, waUrl) =>
      lang === 'bn'
        ? `অবশ্যই! আপনি আপনার পছন্দমতো Design, Color Combination, Features ও Functionality অনুযায়ী Custom Website বা Web Application বানাতে পারবেন। আমাদের সব ওয়েবসাইট Desktop, Tablet ও Mobile Responsive।\n\nআপনার আইডিয়া বা রিকোয়ারমেন্ট শেয়ার করুন অথবা WhatsApp-এ মেসেজ দিন: ${waUrl}`
        : `Yes! You can request a custom website or web application tailored to your design, color combination, and features. All our sites are fully responsive on Desktop, Tablet, and Mobile.\n\nShare your idea with us or message WhatsApp directly: ${waUrl}`,
  },
  {
    id: 'seo_security',
    keywords: [
      { term: 'seo', weight: 7 },
      { term: 'google', weight: 6 },
      { term: 'rank', weight: 5 },
      { term: 'security', weight: 6 },
      { term: 'safe', weight: 5 },
      { term: 'secure', weight: 6 },
      { term: 'data safe', weight: 7 },
      { term: 'এসইও', weight: 7 },
      { term: 'গুগল', weight: 6 },
      { term: 'নিরাপদ', weight: 6 },
      { term: 'সিকিউরিটি', weight: 6 },
    ],
    reply: (lang) =>
      lang === 'bn'
        ? '- Google SEO: আমাদের ওয়েবসাইটগুলোতে SEO-friendly Structure ও প্রয়োজনীয় Search Engine কনফিগারেশন করা হয়। তবে Google Search-এ নির্দিষ্ট Ranking নিশ্চিত করা যায় না।\n- Security: ডেভেলপমেন্টের সময় উপযুক্ত Security Practices ও SSL/HTTPS কনফিগারেশন অনুসরণ করা হয়।'
        : '- Google SEO: Our websites include SEO-friendly structure and search engine configuration, though specific Google rankings cannot be guaranteed.\n- Security: We follow solid security practices during development and configure HTTPS/SSL where supported by the hosting provider.',
  },
  {
    id: 'sales_start_order',
    keywords: [
      { term: 'how to buy', weight: 7 },
      { term: 'how to order', weight: 7 },
      { term: 'how to start', weight: 7 },
      { term: 'want a website', weight: 8 },
      { term: 'need a website', weight: 8 },
      { term: 'buy', weight: 4 },
      { term: 'order', weight: 4 },
      { term: 'confuse', weight: 5 },
      { term: 'which website', weight: 6 },
      { term: 'lagbe', weight: 5 },
      { term: 'website chai', weight: 7 },
      { term: 'nite chai', weight: 7 },
      { term: 'kinbo', weight: 7 },
      { term: 'kivabe suru', weight: 7 },
      { term: 'বানাতে চাই', weight: 7 },
      { term: 'নিতে চাই', weight: 7 },
      { term: 'কিনব', weight: 7 },
      { term: 'কীভাবে শুরু', weight: 7 },
      { term: 'বুঝতে পারছি না', weight: 7 },
      { term: 'অর্ডার', weight: 4 },
    ],
    reply: (lang, ctx, waUrl) => {
      const sampleCount = ctx.templates.length;
      const catalogNote =
        sampleCount > 0
          ? lang === 'bn'
            ? `\nআমাদের সাইটে এখন ${sampleCount}টি রেডিমেড টেমপ্লেট আছে—দাম জানতে লিখুন "দাম ও টেমপ্লেট"।`
            : `\nWe currently have ${sampleCount} ready-made templates—type "templates & pricing" to see them.`
          : '';
      const sysLabel =
        ctx.managementSystems.length > 0
          ? ctx.managementSystems.map((s) => s.name).join(', ')
          : 'কাস্টম সিস্টেম';
      return `দারুণ! আপনি কোন সার্ভিসটি নিতে আগ্রহী?\n- E-commerce Website (এক খরচে সোর্স কোড + ফুল সেটআপ, ২৪ ঘণ্টায় ডেলিভারি, ফ্রি হোস্টিং ও ৬ মাসের সাপোর্ট—শুধু ডোমেইন খরচ আপনার)\n- ম্যানেজমেন্ট সিস্টেম: ${sysLabel} (আলাদা সাবস্ক্রিপশন সার্ভিস—১৫ দিন ফ্রি ট্রায়াল, ৳99/১ মাস থেকে শুরু)\n- Custom Web Application\n\nআপনার ব্যবসার ধরন বলুন অথবা সরাসরি WhatsApp-এ নক দিন: ${waUrl}`;
    },
  },
  {
    id: 'license_dashboard_process',
    keywords: [
      { term: 'license', weight: 7 },
      { term: 'certificate', weight: 7 },
      { term: 'source code', weight: 7 },
      { term: 'zip', weight: 7 },
      { term: 'download', weight: 6 },
      { term: 'dashboard', weight: 6 },
      { term: 'coupon', weight: 7 },
      { term: 'discount', weight: 6 },
      { term: 'offer', weight: 5 },
      { term: 'লাইসেন্স', weight: 7 },
      { term: 'সার্টিফিকেট', weight: 7 },
      { term: 'সোর্স কোড', weight: 7 },
      { term: 'ডাউনলোড', weight: 6 },
      { term: 'ড্যাশবোর্ড', weight: 6 },
      { term: 'কুপন', weight: 7 },
      { term: 'ছাড়', weight: 6 },
      { term: 'ডিসকাউন্ট', weight: 6 },
      { term: 'কোড পাব', weight: 7 },
      { term: 'code pabo', weight: 7 },
      { term: 'source code pabo', weight: 8 },
    ],
    reply: (_lang, _ctx, waUrl) =>
      `প্রতিটি অর্ডারেই আপনি পাবেন:\n- ইউনিক License Key ও প্রিন্টেবল License Certificate\n- Customer Dashboard থেকে সম্পূর্ণ Source Code (.zip) নিরাপদ ডাউনলোড\n- লাইভ অর্ডার ট্র্যাকার (Pending → Payment Verified → Code Delivered → Setup in Progress → Live)\n- Dashboard-এ Store Setup Onboarding ফর্ম—যেখানে দোকানের নাম, লোগো ও ডোমেইন তথ্য দিলেই ২৪ ঘণ্টার মধ্যে ফুল সেটআপ করে দেওয়া হয়\n- Checkout পেজে বৈধ কুপন কোড থাকলে ডিসকাউন্ট পাবেন!\n\nবিস্তারিত সহায়তার জন্য WhatsApp: ${waUrl}`,
  },
  {
    id: 'contact_whatsapp',
    keywords: [
      { term: 'contact', weight: 6 },
      { term: 'whatsapp', weight: 7 },
      { term: 'phone', weight: 5 },
      { term: 'number', weight: 5 },
      { term: 'call', weight: 5 },
      { term: 'jogajog', weight: 7 },
      { term: 'kotha bolbo', weight: 6 },
      { term: 'kotha bolte chai', weight: 7 },
      { term: 'যোগাযোগ', weight: 6 },
      { term: 'হোয়াটসঅ্যাপ', weight: 7 },
      { term: 'নম্বর', weight: 5 },
      { term: 'ফোন', weight: 5 },
      { term: 'কথা বলব', weight: 6 },
    ],
    reply: (_lang, _ctx, waUrl) =>
      `সরাসরি আমাদের টিমের সাথে কথা বলতে WhatsApp-এ নক দিন: ${waUrl}`,
  },
];

export function buildFaqBotReply(
  message: string,
  context: ChatbotContextSnapshot,
  preferredLang?: 'en' | 'bn'
): string {
  const lang = detectReplyLang(message, preferredLang);
  const normalized = normalize(message);
  const waUrl = `https://wa.me/${context.supportWhatsapp}`;

  // 1. Direct match against a live template name/slug
  for (const tpl of context.templates) {
    const slugMatch = tpl.slug && normalized.includes(tpl.slug.toLowerCase());
    const enMatch = tpl.name_en && tpl.name_en.length >= 3 && normalized.includes(tpl.name_en.toLowerCase());
    const bnMatch = tpl.name_bn && tpl.name_bn.length >= 2 && normalized.includes(tpl.name_bn.toLowerCase());
    if (slugMatch || enMatch || bnMatch) {
      const name = lang === 'bn' ? `${tpl.name_bn} (${tpl.name_en})` : tpl.name_en;
      const demoLine = tpl.live_demo_url ? `\nLive Demo: ${tpl.live_demo_url}` : '';
      const tagline = lang === 'bn' ? tpl.tagline_bn || tpl.tagline_en : tpl.tagline_en || tpl.tagline_bn;
      return lang === 'bn'
        ? `${name}\n${tagline ? `${tagline}\n` : ''}মূল্য: ৳${tpl.price_setup} (একই খরচে সোর্স কোড + ফুল সেটআপ, ফ্রি হোস্টিং সেটআপ, ২৪ ঘণ্টায় ডেলিভারি ও ৬ মাসের সাপোর্ট; শুধু ডোমেইন খরচ আপনার নিজের)\nবিস্তারিত: https://webkino.site/templates/${tpl.slug}${demoLine}`
        : `${name}\n${tagline ? `${tagline}\n` : ''}Price: ৳${tpl.price_setup} (one price includes source code + full setup, free hosting setup, 24-hour delivery & 6-month support; only the domain cost is yours)\nDetails: https://webkino.site/templates/${tpl.slug}${demoLine}`;
    }
  }

  // 2. Direct match against active management system name
  for (const sys of context.managementSystems) {
    if (sys.name && sys.name.length >= 3 && normalized.includes(sys.name.toLowerCase())) {
      const isStudent = /student/i.test(sys.name);
      if (isStudent) {
        const wantsFeatures =
          /(feature|detail|bistarito|ki ki thake|due|receipt|partial|batch|ফিচার|বিস্তারিত|বকেয়া|বকেয়া|রশিদ|আংশিক|ব্যাচ|আয়-ব্যয়|আয়-ব্যয়)/i.test(
            normalized
          );
        const wantsPricing =
          /(price|pricing|plan|trial|dam|koto|taka|subscription|দাম|কত|টাকা|প্ল্যান|ট্রায়াল|ট্রায়াল|সাবস্ক্রিপশন|99|299|699)/i.test(
            normalized
          );
        if (wantsFeatures) {
          return `Student Management System-এর মূল ফিচারসমূহ (কোচিং ও প্রাইভেট টিউটরদের জন্য):\n- শিক্ষার্থী ব্যবস্থাপনা (অটো স্টুডেন্ট আইডি, ব্যাচ, ছবি আপলোড সর্বোচ্চ ১ MB, ঐচ্ছিক অভিভাবকের নম্বর ও ঠিকানা)\n- ক্লাস ও বিষয়ভিত্তিক ব্যাচ পরিচালনা\n- মাসিক ও আংশিক ফি ট্র্যাকিং (পুরোনো হিস্ট্রিসহ)\n- রিয়েল-টাইম বকেয়া ফি (Due) তালিকা ও দ্রুত Paid মার্ক\n- প্রিন্টযোগ্য রশিদ ও মাসিক আয়-ব্যয়ের ওভারভিউ\n- এক ক্লিকে বাংলা | EN ভাষা পরিবর্তন\n- Google ও Email/Password লগইন, প্রতিটি কোচিং-এর ডেটা আলাদা ও সুরক্ষিত\n\nপ্ল্যান: ১৫ দিন ফ্রি ট্রায়াল (৫০ জন), ৳99/১ মাস, ৳299/৬ মাস, ৳699/১২ মাস (আনলিমিটেড)।${sys.destination_url ? `\nলিংক: ${sys.destination_url}` : ''}`;
        }
        if (wantsPricing) {
          return `Student Management System-এর ফ্রি ট্রায়াল ও প্রাইসিং প্ল্যান:\n- ফ্রি ট্রায়াল: ১৫ দিন সম্পূর্ণ ফ্রি (প্রথম লগইনেই চালু, সর্বোচ্চ ৫০ জন শিক্ষার্থী)\n- স্টার্টিং প্যাকেজ: ৳99 / ১ মাস (৩০ দিন) — সর্বোচ্চ ১০০ জন শিক্ষার্থী\n- ফুল অ্যাক্সেস (Most Popular): ৳299 / ৬ মাস (১৮০ দিন) — সর্বোচ্চ ২৫০ জন শিক্ষার্থী\n- আনলিমিটেড বার্ষিক: ৳699 / ১২ মাস (৩৬৫ দিন) — আনলিমিটেড শিক্ষার্থী${sys.destination_url ? `\n\nশুরু করুন: ${sys.destination_url}` : ''}\nপ্রয়োজনে WhatsApp: ${waUrl}`;
        }
        return `Student Management System কোচিং সেন্টার ও প্রাইভেট টিউটরদের জন্য তৈরি একটি আলাদা ওয়েব-ভিত্তিক সাবস্ক্রিপশন সার্ভিস। এক ড্যাশবোর্ডেই শিক্ষার্থী, ব্যাচ, মাসিক/আংশিক ফি, বকেয়া, প্রিন্টযোগ্য রশিদ ও আয়-ব্যয়ের হিসাব রাখা যায়।\n- ১৫ দিন ফ্রি ট্রায়াল (৫০ জন শিক্ষার্থী)\n- ৳99 / ১ মাস (১০০ জন)\n- ৳299 / ৬ মাস (২৫০ জন)\n- ৳699 / ১২ মাস (আনলিমিটেড)${sys.destination_url ? `\nলিংক: ${sys.destination_url}` : ''}\nবিস্তারিত ফিচার জানতে চাইলে বলুন!`;
      }
      return `${sys.name}${sys.description ? ` — ${sys.description}` : ''}${sys.destination_url ? `\nলিংক: ${sys.destination_url}` : ''}\nবিস্তারিত জানতে WhatsApp: ${waUrl}`;
    }
  }

  // 3. Weighted keyword matching across all WebKino FAQ rules
  let bestRule: FaqRule | null = null;
  let bestScore = 0;

  for (const rule of FAQ_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      const term = kw.term.toLowerCase();
      if (normalized === term) {
        score += kw.weight * 2;
      } else if (term.length <= 3 && !/[\u0980-\u09FF]/.test(term)) {
        // Short ASCII tokens must match as whole words to avoid false hits (e.g. "hi" inside "this")
        const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(normalized)) {
          score += kw.weight;
        }
      } else if (normalized.includes(term)) {
        score += kw.weight;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
    }
  }

  if (bestRule && bestScore > 0) {
    return bestRule.reply(lang, context, waUrl);
  }

  // 4. Short, friendly default response
  return `আমরা ই-কমার্স ওয়েবসাইট ও ম্যানেজমেন্ট সিস্টেম এক খরচেই তৈরি ও সেটআপ করে দিই (শুধু ডোমেইন খরচ আপনার)। আপনি কোনটি নিতে চান বা কী জানতে চান বলুন—অথবা সরাসরি WhatsApp-এ লিখতে পারেন: ${waUrl}`;
}
