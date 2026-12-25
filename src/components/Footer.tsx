import { Link } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { WebKinoLogo } from './WebKinoLogo';

export function Footer() {
  const { t, config, user } = useApp();
  const dashboardHref =
    user?.role === 'admin' ? '/admin' : user?.role === 'sub_admin' ? '/sub-admin' : '/dashboard';
  const whatsappNumber = config?.supportWhatsapp || '8801700000000';
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
    'Hello WebKino team, I have a question about an e-commerce template.'
  )}`;

  return (
    <footer className="bg-[#231F6B] text-white mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <WebKinoLogo variant="dark" size="md" />
            <p className="mt-3 text-sm text-indigo-100/80 max-w-xs leading-relaxed">
              {t.footer.tagline}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold text-white mb-3">
              {t.footer.links}
            </p>
            <div className="flex flex-col gap-2 text-sm text-indigo-100/80">
              <Link to="/#templates" className="hover:text-[#F25C05] transition-colors">
                {t.nav.templates}
              </Link>
              <Link to="/#services" className="hover:text-[#F25C05] transition-colors">
                {t.nav.services}
              </Link>
              <Link to="/#about" className="hover:text-[#F25C05] transition-colors">
                {t.footer.about}
              </Link>
              <Link to={dashboardHref} className="hover:text-[#F25C05] transition-colors">
                {t.nav.dashboard}
              </Link>
              <Link to="/checkout" className="hover:text-[#F25C05] transition-colors">
                {t.checkout.heading}
              </Link>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-white mb-3">
              {t.footer.support}
            </p>
            <div className="flex flex-col items-start gap-3">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#F25C05] hover:text-orange-300 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {t.dashboard.whatsappSupport}
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-indigo-100/70">
          <span>© {new Date().getFullYear()} {t.footer.copyright}</span>
          <span>bKash · Nagad</span>
        </div>
      </div>
    </footer>
  );
}
