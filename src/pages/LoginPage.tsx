import { FormEvent, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Eye, EyeOff } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ApiError, apiRequest, getDashboardPath } from '../lib/api';
import { auth, db, googleProvider } from '../lib/firebase';
import type { User } from '../types';
import { WebKinoLogo } from '../components/WebKinoLogo';

function formatAuthError(err: unknown, lang: 'en' | 'bn'): string {
  if (err instanceof ApiError) {
    const lower = err.message.toLowerCase();
    if (err.status === 403 && lower.includes('deactivated')) {
      return lang === 'bn'
        ? 'এই সাব-অ্যাডমিন অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে। অনুগ্রহ করে মেইন অ্যাডমিনের সাথে যোগাযোগ করুন।'
        : err.message;
    }
    if (err.status === 403 && lower.includes('admin')) {
      return lang === 'bn'
        ? 'অ্যাডমিন অ্যাকাউন্টে ঢুকতে অ্যাডমিন আইডি ও পাসওয়ার্ড দিয়ে সাইন ইন করুন।'
        : err.message;
    }
    if (err.status === 401 && lower.includes('invalid')) {
      return lang === 'bn'
        ? 'ইমেইল, ইউজার আইডি অথবা পাসওয়ার্ড সঠিক নয়।'
        : 'Invalid email, User ID, or password.';
    }
    if (err.status === 429) {
      return lang === 'bn'
        ? 'অনেকবার ভুল চেষ্টা করা হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।'
        : err.message;
    }
    return err.message;
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return lang === 'bn'
        ? 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।'
        : 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return lang === 'bn'
        ? 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে সাইন ইন করুন।'
        : 'An account with this email already exists. Please sign in instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return lang === 'bn'
        ? 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।'
        : 'Invalid email or password.';
    case 'auth/weak-password':
      return lang === 'bn'
        ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
        : 'Password should be at least 6 characters.';
    case 'auth/too-many-requests':
      return lang === 'bn'
        ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
        : 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return lang === 'bn'
        ? 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
        : 'Network error. Please check your connection and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return lang === 'bn'
        ? 'Google লগইন পপআপ বন্ধ করা হয়েছে।'
        : 'Google sign-in popup was closed.';
    case 'auth/popup-blocked':
      return lang === 'bn'
        ? 'ব্রাউজার Google লগইন পপআপ ব্লক করেছে। পপআপ অনুমতি দিন অথবা ইমেইল দিয়ে সাইন ইন করুন।'
        : 'Your browser blocked the Google sign-in popup. Allow popups or continue with email.';
    case 'auth/operation-not-allowed':
      return lang === 'bn'
        ? 'Firebase Console-এ এই সাইন-ইন পদ্ধতিটি চালু করুন।'
        : 'Please enable this sign-in method in Firebase Console → Authentication.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return lang === 'bn'
        ? `এই ডোমেইনটি (${host}) Firebase Console → Authentication → Settings → Authorized domains-এ যোগ করুন।`
        : `Add this domain (${host}) under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

async function syncFirestoreUserProfile(fbUser: FirebaseUser, fallbackName?: string) {
  try {
    const userRef = doc(db, 'users', fbUser.uid);
    const snap = await getDoc(userRef);
    const provider = fbUser.providerData[0]?.providerId || 'password';
    const resolvedName =
      fbUser.displayName || fallbackName || fbUser.email?.split('@')[0] || 'Customer';
    if (!snap.exists()) {
      await setDoc(userRef, {
        name: resolvedName,
        email: (fbUser.email || '').toLowerCase(),
        photoURL: fbUser.photoURL || '',
        provider,
        role: 'customer',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        userRef,
        {
          name: fbUser.displayName || snap.data().name || fallbackName || 'Customer',
          photoURL: fbUser.photoURL || snap.data().photoURL || '',
          provider,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch {
    // Gracefully skip if Firestore is offline or rules are not yet published
  }
}

export function LoginPage() {
  const { lang, t, user, authLoading, setUser } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const rawNext = searchParams.get('next') || '';
  const safeNext =
    rawNext.startsWith('/') &&
    !rawNext.startsWith('//') &&
    !rawNext.startsWith('/admin') &&
    !rawNext.startsWith('/sub-admin')
      ? rawNext
      : '';

  const startsInRegister =
    location.pathname === '/signup' ||
    location.pathname === '/register' ||
    searchParams.get('mode') === 'register' ||
    searchParams.get('mode') === 'signup';

  const [mode, setMode] = useState<'login' | 'register'>(startsInRegister ? 'register' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(startsInRegister ? 'register' : 'login');
    setError('');
    setNotice('');
  }, [startsInRegister]);

  useEffect(() => {
    if (!authLoading && user) {
      const target =
        user.role === 'customer' ? safeNext || '/dashboard' : getDashboardPath(user.role);
      navigate(target, { replace: true });
    }
  }, [authLoading, user, navigate, safeNext]);

  const completeFirebaseSession = async (
    fbUser: FirebaseUser,
    fallbackName?: string,
    forceRefreshToken = false
  ) => {
    try {
      const idToken = await fbUser.getIdToken(forceRefreshToken);
      const data = await apiRequest<{ user: User }>('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          displayName: fallbackName || fbUser.displayName || undefined,
        }),
      });
      setUser(data.user);
      // Sync Firestore profile in background for customer accounts only
      if (data.user.role === 'customer') {
        void syncFirestoreUserProfile(fbUser, fallbackName);
      }
      const target =
        data.user.role === 'customer' ? safeNext || '/dashboard' : getDashboardPath(data.user.role);
      navigate(target, { replace: true });
    } catch (err) {
      await signOut(auth).catch(() => {});
      throw err;
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await completeFirebaseSession(cred.user);
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট লিংক পেতে আগে উপরে আপনার ইমেইল লিখুন।'
          : 'Enter your email address above first to receive a password reset link.'
      );
      return;
    }
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice(
        lang === 'bn'
          ? `${trimmedEmail} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে (ইনবক্স বা স্প্যাম চেক করুন)।`
          : `Password reset link sent to ${trimmedEmail} (check your inbox or spam folder).`
      );
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    const trimmedId = email.trim();
    const trimmedName = name.trim();

    try {
      if (mode === 'register') {
        if (trimmedName.length < 2) {
          setError(
            lang === 'bn'
              ? 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
              : 'Please enter your full name (at least 2 characters).'
          );
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedId, password);
        await updateProfile(cred.user, { displayName: trimmedName }).catch(() => {});
        await completeFirebaseSession(cred.user, trimmedName, true);
        return;
      }

      // Admin or Sub-Admin login via unique User ID (no "@" symbol; Sub-Admins verify against Firebase Auth on backend)
      if (!trimmedId.includes('@')) {
        const data = await apiRequest<{ user: User }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: trimmedId, password }),
        });
        setUser(data.user);
        const target =
          data.user.role === 'customer'
            ? safeNext || '/dashboard'
            : getDashboardPath(data.user.role);
        navigate(target, { replace: true });
        return;
      }

      // Customer Email/Password sign-in via Firebase Auth
      const cred = await signInWithEmailAndPassword(auth, trimmedId, password);
      await completeFirebaseSession(cred.user);
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-14">
      <div className="bg-white dark:bg-[#16143A] border border-[#231F6B]/15 dark:border-[#34306E] rounded-xl p-6 sm:p-8">
        <div className="mb-5">
          <WebKinoLogo size="md" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-[#231F6B] dark:text-white">
          {mode === 'login' ? t.auth.signInTitle : t.auth.registerTitle}
        </h1>
        <p className="mt-1.5 text-sm text-[#231F6B]/70 dark:text-indigo-100/75">
          {t.auth.subtitle}
        </p>

        <div className="mt-6 grid grid-cols-2 p-1 bg-[#231F6B]/[0.06] dark:bg-[#0E0D26] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setNotice('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[#231F6B] text-white dark:bg-[#F25C05]'
                : 'text-[#231F6B]/70 dark:text-indigo-100/75 hover:text-[#231F6B] dark:hover:text-white'
            }`}
          >
            {t.auth.tabSignIn}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setNotice('');
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[#231F6B] text-white dark:bg-[#F25C05]'
                : 'text-[#231F6B]/70 dark:text-indigo-100/75 hover:text-[#231F6B] dark:hover:text-white'
            }`}
          >
            {lang === 'bn' ? 'সাইন আপ' : 'Sign Up'}
          </button>
        </div>

        {/* Google Sign-In / Sign-Up via Firebase */}
        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogleSignIn}
          className="mt-6 w-full py-2.5 px-4 text-sm font-semibold text-[#231F6B] dark:text-white bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] hover:bg-[#F7F7FC] dark:hover:bg-[#1D1A4A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-2.5"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          {t.auth.googleBtn}
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-[#231F6B]/50 dark:text-indigo-200/55">
          <div className="flex-1 h-px bg-[#231F6B]/12 dark:bg-[#2E2A64]" />
          <span>
            {mode === 'login'
              ? lang === 'bn'
                ? 'অথবা ইমেইল / ইউজার আইডি দিয়ে করুন'
                : 'or continue with email / User ID'
              : t.auth.orDivider}
          </span>
          <div className="flex-1 h-px bg-[#231F6B]/12 dark:bg-[#2E2A64]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
                {t.auth.nameLabel}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={lang === 'bn' ? 'আপনার পূর্ণ নাম' : 'Tariq Hasan'}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100 mb-1.5">
              {mode === 'login'
                ? lang === 'bn'
                  ? 'ইমেইল বা ইউজার আইডি'
                  : 'Email or User ID'
                : t.auth.emailLabel}
            </label>
            <input
              type={mode === 'login' ? 'text' : 'email'}
              required
              autoComplete={mode === 'login' ? 'username' : 'email'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={
                mode === 'login'
                  ? lang === 'bn'
                    ? 'name@example.com অথবা ইউজার আইডি'
                    : 'name@example.com or user_id'
                  : 'name@example.com'
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-[#231F6B] dark:text-indigo-100">
                {t.auth.passwordLabel}
              </label>
              {mode === 'login' && (email.trim() === '' || email.includes('@')) && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleForgotPassword}
                  className="text-[11px] font-medium text-[#D94E00] dark:text-[#FF8A4C] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'login' ? 1 : 6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white dark:bg-[#0E0D26] border border-[#231F6B]/20 dark:border-[#34306E] rounded-lg text-[#231F6B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F25C05]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword
                    ? lang === 'bn'
                      ? 'পাসওয়ার্ড লুকান'
                      : 'Hide password'
                    : lang === 'bn'
                      ? 'পাসওয়ার্ড দেখুন'
                      : 'Show password'
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#231F6B]/55 dark:text-indigo-200/60 hover:text-[#231F6B] dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mode === 'register' && (
              <p className="mt-1 text-[11px] text-[#231F6B]/55 dark:text-indigo-200/60">
                {lang === 'bn' ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।' : 'Use at least 6 characters.'}
              </p>
            )}
          </div>

          {notice && (
            <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-md px-3 py-2">
              {notice}
            </p>
          )}

          {error && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-md px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-semibold text-white bg-[#F25C05] hover:bg-[#D94E00] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {submitting
              ? t.auth.working
              : mode === 'login'
                ? t.auth.signInBtn
                : t.auth.registerBtn}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#231F6B]/70 dark:text-indigo-200/75">
          {mode === 'login' ? (
            <>
              {lang === 'bn' ? 'নতুন ব্যবহারকারী?' : "Don't have an account?"}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setNotice('');
                }}
                className="font-semibold text-[#D94E00] dark:text-[#FF8A4C] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সাইন আপ করুন' : 'Sign up'}
              </button>
            </>
          ) : (
            <>
              {lang === 'bn' ? 'আগে থেকেই অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setNotice('');
                }}
                className="font-semibold text-[#D94E00] dark:text-[#FF8A4C] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সাইন ইন করুন' : 'Sign in'}
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
