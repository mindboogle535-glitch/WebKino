import { useLayoutEffect, useRef } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { ChatbotWidget } from './components/ChatbotWidget';
import { HomePage } from './pages/HomePage';
import { TemplateDetailPage } from './pages/TemplateDetailPage';
import { LiveDemoPage } from './pages/LiveDemoPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AdminPage } from './pages/AdminPage';
import { ManagementSystemPage } from './pages/ManagementSystemPage';

if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

function forceScrollTop() {
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function AppShell() {
  const location = useLocation();
  const isInitialMount = useRef(true);
  const isDemoRoute = location.pathname.startsWith('/demo/');
  const isAdminRoute =
    location.pathname.startsWith('/admin') || location.pathname.startsWith('/sub-admin');

  useLayoutEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      // On initial load / browser refresh, strip any leftover section hash and stay at top
      if (location.hash) {
        window.history.replaceState(null, '', location.pathname + location.search);
      }
      forceScrollTop();
      return;
    }

    if (location.hash) {
      const targetId = location.hash.slice(1);
      requestAnimationFrame(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          forceScrollTop();
        }
      });
    } else {
      forceScrollTop();
    }
  }, [location.pathname, location.hash, location.search]);

  // Interactive demo preview runs in its own isolated shell
  if (isDemoRoute) {
    return (
      <Routes>
        <Route path="/demo/:slug" element={<LiveDemoPage />} />
      </Routes>
    );
  }

  // Admin & Sub-Admin portals run separately at /admin and /sub-admin without public storefront navbar/footer
  if (isAdminRoute) {
    return (
      <Routes>
        <Route path="/admin/*" element={<AdminPage />} />
        <Route path="/sub-admin/*" element={<AdminPage />} />
      </Routes>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7FC] text-[#1A1845] dark:bg-[#0E0D26] dark:text-slate-100 webkino-ambient-canvas transition-colors duration-200">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/templates/:slug" element={<TemplateDetailPage />} />
          <Route path="/management-system" element={<ManagementSystemPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<LoginPage />} />
          <Route path="/register" element={<LoginPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>
      <Footer />
      <ChatbotWidget />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AppProvider>
  );
}
