import { Award, Printer, ShieldCheck, X } from 'lucide-react';
import type { OrderRecord } from '../types';
import { formatBDT } from '../lib/api';

export const DEFAULT_OWNER_SIGNATURE_URL = '/assets/aistudio/Elegant_Jakariya_Signature_407283e5.png';

interface LicenseCertificateModalProps {
  order: OrderRecord;
  lang: 'en' | 'bn';
  customerName: string;
  customerEmail: string;
  signatureUrl?: string;
  ownerName?: string;
  onClose: () => void;
}

export function LicenseCertificateModal({
  order,
  lang,
  customerName,
  customerEmail,
  signatureUrl,
  ownerName = 'Jakariya Islam',
  onClose,
}: LicenseCertificateModalProps) {
  const resolvedSignatureUrl = signatureUrl?.trim() || DEFAULT_OWNER_SIGNATURE_URL;

  const handlePrint = () => {
    window.print();
  };

  const issueDate = order.created_at
    ? new Date(order.created_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : new Date().toLocaleDateString();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="relative w-full max-w-4xl bg-white text-slate-900 rounded-2xl shadow-2xl overflow-hidden print:shadow-none print:w-full print:max-w-none print:rounded-none">
        {/* Modal Controls (Hidden in Print) */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#231F6B] text-white print:hidden">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#F25C05]" />
            <span className="text-sm font-semibold tracking-wide">
              {lang === 'bn' ? 'অফিসিয়াল সফটওয়্যার লাইসেন্স সার্টিফিকেট' : 'Official Software License Certificate'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {lang === 'bn' ? 'প্রিন্ট / PDF সেভ করুন' : 'Print / Save PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Certificate Container (A4 Printable Layout) */}
        <div
          id="webkino-license-certificate"
          className="p-6 sm:p-12 bg-radial-[at_top_right] from-amber-50/40 via-white to-slate-50 relative print:p-6"
        >
          {/* Ornate Luxury Guilloche Border */}
          <div className="border-4 border-double border-[#231F6B]/30 rounded-xl p-6 sm:p-10 relative overflow-hidden bg-white/90">
            {/* Corner Decorative Accents */}
            <div className="absolute top-2 left-2 w-8 h-8 border-t-2 border-l-2 border-[#F25C05]" />
            <div className="absolute top-2 right-2 w-8 h-8 border-t-2 border-r-2 border-[#F25C05]" />
            <div className="absolute bottom-2 left-2 w-8 h-8 border-b-2 border-l-2 border-[#F25C05]" />
            <div className="absolute bottom-2 right-2 w-8 h-8 border-b-2 border-r-2 border-[#F25C05]" />

            {/* Subtle Center Watermark */}
            <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none select-none">
              <span className="text-9xl font-black font-mono tracking-widest text-[#231F6B]">
                WEBKINO
              </span>
            </div>

            {/* Certificate Header */}
            <div className="text-center space-y-2 relative">
              <div className="flex items-center justify-center gap-2 mb-2">
                <span className="text-xs font-bold tracking-[0.3em] uppercase text-[#F25C05]">
                  WebKino Software Systems
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-serif font-bold tracking-tight text-[#231F6B] uppercase">
                {lang === 'bn' ? 'বাণিজ্যিক সফটওয়্যার লাইসেন্স সার্টিফিকেট' : 'Commercial Software License'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 font-serif italic max-w-xl mx-auto">
                {lang === 'bn'
                  ? 'এই সার্টিফিকেটটি দ্বারা প্রত্যয়ন করা হচ্ছে যে গ্রাহক বৈধভাবে এই সফটওয়্যারটি ব্যবহারের সম্পূর্ণ বাণিজ্যিক অধিকার লাভ করেছেন।'
                  : 'This official document certifies that the licensee has acquired authentic, perpetual commercial right-to-use.'}
              </p>
            </div>

            {/* License Details Grid */}
            <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs sm:text-sm">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'bn' ? 'লাইসেন্সধারী (Licensee)' : 'Licensed To (Licensee)'}
                </span>
                <p className="text-base font-bold text-[#231F6B]">
                  {customerName || 'Authorized Customer'}
                </p>
                <p className="text-xs text-slate-500">{customerEmail}</p>
              </div>

              <div className="space-y-1 sm:text-right">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'bn' ? 'অর্ডার কোড ও তারিখ' : 'Order Reference & Issue Date'}
                </span>
                <p className="text-base font-mono font-bold text-[#231F6B]">
                  {order.order_code}
                </p>
                <p className="text-xs text-slate-500">{issueDate}</p>
              </div>
            </div>

            {/* Licensed Product Box */}
            <div className="mt-6 p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#F25C05]">
                  {lang === 'bn' ? 'লাইসেন্সকৃত টেমপ্লেট' : 'Licensed Template & Architecture'}
                </span>
                <h3 className="text-lg font-bold text-[#231F6B]">
                  {lang === 'bn' ? order.template_name_bn || order.template_name_en : order.template_name_en}
                </h3>
                <p className="text-xs text-slate-600 font-mono mt-0.5">
                  Package: {order.package_type === 'setup' ? 'Source Code + Complete Setup' : 'Source Code Only'}
                </p>
              </div>

              <div className="sm:text-right">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {lang === 'bn' ? 'পরিশোধিত মূল্য' : 'Authorized Fee Paid'}
                </span>
                <p className="text-lg font-mono font-bold text-emerald-700">
                  {formatBDT(order.amount, lang)} (Verified)
                </p>
              </div>
            </div>

            {/* Cryptographic License Key Highlight */}
            <div className="mt-6 text-center p-4 rounded-xl border-2 border-dashed border-[#231F6B]/30 bg-[#231F6B]/[0.02]">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                {lang === 'bn' ? 'অনন্য ক্রিপ্টোগ্রাফিক লাইসেন্স কী (Unique License Key)' : 'Unique Cryptographic License Key'}
              </span>
              <p className="mt-1 font-mono text-base sm:text-xl font-bold tracking-wider text-[#231F6B] select-all">
                {order.license_key || 'WK-VALID-AUTHORIZED-KEY'}
              </p>
            </div>

            {/* Terms of Grant */}
            <div className="mt-6 text-[11px] text-slate-500 leading-relaxed space-y-1">
              <p className="font-semibold text-slate-700">
                {lang === 'bn' ? 'লাইসেন্স শর্তাবলী ও বাণিজ্যিক ব্যবহারের অধিকার:' : 'Terms of Grant & Rights Conferred:'}
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                <li>
                  {lang === 'bn'
                    ? '১টি প্রোডাকশন ডোমেইনে সম্পূর্ণ বাণিজ্যিক ব্যবহারের জন্য চিরস্থায়ী লাইসেন্স।'
                    : 'Perpetual, non-exclusive right for commercial production deployment on 1 custom domain.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'কোড মডিফিকেশন ও কাস্টমাইজেশন সম্পূর্ণ অনুমোদিত; পুনরবন্টন বা সরাসরি রিসেল নিষিদ্ধ।'
                    : 'Full right to modify source code; direct resale or distribution of raw source code is prohibited.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'ডিজিটাল যাচাইযোগ্যতা WebKino অথেন্টিকেশন সার্ভারের মাধ্যমে সংরক্ষিত।'
                    : 'Digital validity verified via WebKino Secure Issuer Ledger.'}
                </li>
              </ul>
            </div>

            {/* Signature & Seal Footer */}
            <div className="mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-8">
              {/* Official Gold/Indigo Seal */}
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full border-2 border-[#F25C05] flex items-center justify-center p-1 bg-amber-50 shadow-inner">
                  <div className="w-full h-full rounded-full border border-dashed border-[#F25C05] flex flex-col items-center justify-center text-center">
                    <Award className="w-5 h-5 text-[#F25C05]" />
                    <span className="text-[7px] font-extrabold uppercase tracking-tighter text-[#231F6B]">
                      Verified
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#231F6B]">
                    WebKino Certified
                  </p>
                  <p className="text-[10px] text-slate-400">Authentic Software Issuance</p>
                </div>
              </div>

              {/* Owner Signature Section */}
              <div className="text-center sm:text-right min-w-[200px]">
                <div className="h-16 flex items-end justify-center sm:justify-end pb-0.5">
                  <img
                    src={resolvedSignatureUrl}
                    alt="Owner Signature"
                    className="max-h-16 max-w-[220px] w-auto object-contain mix-blend-multiply select-none pointer-events-none"
                  />
                </div>
                <div className="border-t border-slate-400/60 pt-1.5 mt-1">
                  <p className="text-xs font-bold text-[#231F6B]">
                    {ownerName}
                  </p>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider">
                    {lang === 'bn' ? 'প্রতিষ্ঠাতা ও স্বত্বাধিকারী, WebKino' : 'Founder & Owner, WebKino'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
