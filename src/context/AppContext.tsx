import React, { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import type { Language, ManagementSystemItem, PlatformConfig, ThemeMode, User } from '../types';
import { apiRequest } from '../lib/api';
import { getTranslations } from '../i18n/translations';

interface AppContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: ReturnType<typeof getTranslations>;
  theme: ThemeMode;
  toggleTheme: () => void;
  user: User | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
  config: PlatformConfig | null;
  refreshConfig: () => Promise<void>;
  managementSystems: ManagementSystemItem[];
  managementSystemsLoaded: boolean;
  refreshManagementSystems: () => Promise<void>;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('webkino_lang');
    return saved === 'en' ? 'en' : 'bn';
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('webkino_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [config, setConfig] = useState<PlatformConfig | null>(null);
  const [managementSystems, setManagementSystems] = useState<ManagementSystemItem[]>([]);
  const [managementSystemsLoaded, setManagementSystemsLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    localStorage.setItem('webkino_lang', next);
    document.documentElement.lang = next;
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('webkino_theme', next);
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: User | null }>('/api/auth/me');
      if (data.user) {
        setUser(data.user);
        return;
      }

      // If no backend cookie exists yet, check if a customer is already signed in via Firebase Auth
      const [{ onAuthStateChanged, signOut }, { auth }] = await Promise.all([
        import('firebase/auth'),
        import('../lib/firebase'),
      ]);
      const fbUser = await new Promise<import('firebase/auth').User | null>((resolve) => {
        const unsub = onAuthStateChanged(
          auth,
          (u) => {
            unsub();
            resolve(u);
          },
          () => {
            unsub();
            resolve(null);
          }
        );
      });

      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          const exchanged = await apiRequest<{ user: User }>('/api/auth/firebase', {
            method: 'POST',
            body: JSON.stringify({
              idToken,
              displayName: fbUser.displayName || undefined,
            }),
          });
          setUser(exchanged.user);
          return;
        } catch {
          await signOut(auth).catch(() => {});
        }
      }

      setUser(null);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await apiRequest<PlatformConfig>('/api/config');
      setConfig(data);
    } catch {
      // config fallback handled gracefully in UI
    }
  }, []);

  const refreshManagementSystems = useCallback(async () => {
    try {
      const data = await apiRequest<{ systems: ManagementSystemItem[] }>('/api/management-systems');
      setManagementSystems(Array.isArray(data.systems) ? data.systems : []);
    } catch {
      setManagementSystems([]);
    } finally {
      setManagementSystemsLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    refreshConfig();
    refreshManagementSystems();
  }, [refreshUser, refreshConfig, refreshManagementSystems]);

  const logout = useCallback(async () => {
    try {
      const [{ signOut }, { auth }] = await Promise.all([
        import('firebase/auth'),
        import('../lib/firebase'),
      ]);
      await signOut(auth).catch(() => {});
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      try {
        Object.keys(sessionStorage).forEach((k) => {
          if (k.startsWith('webkino_subadmin_lang_init_')) {
            sessionStorage.removeItem(k);
          }
        });
      } catch {
        // Ignore storage errors
      }
      setUser(null);
    }
  }, []);

  const t = getTranslations(lang);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        t,
        theme,
        toggleTheme,
        user,
        authLoading,
        refreshUser,
        setUser,
        logout,
        config,
        refreshConfig,
        managementSystems,
        managementSystemsLoaded,
        refreshManagementSystems,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
