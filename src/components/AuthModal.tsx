import React, { useEffect, useState } from 'react';
import { X, Mail, Lock, User, GraduationCap, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    authModalReason,
    closeAuthModal,
    signInWithGoogle,
    loginWithPassword,
    registerStudent,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(authModalMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [college, setCollege] = useState('');
  const [targetYear, setTargetYear] = useState(2027);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(authModalMode);
    setError(null);
    setInfoMessage(null);
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) return null;

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setError(msg.includes('popup-closed') ? 'Sign-in popup was closed before completing.' : msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: { email },
          tokenOverride: null,
        });
        setInfoMessage(res.message);
      } else if (mode === 'login') {
        if (!password) {
          setError('Please enter your password.');
          return;
        }
        await loginWithPassword(email, password);
      } else {
        if (fullName.trim().length < 2) {
          setError('Please enter your full name.');
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters long.');
          return;
        }
        await registerStudent({ fullName, email, password, college, targetYear });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E5E5E5] bg-white p-6 shadow-2xl dark:border-[#27272D] dark:bg-[#141418]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E5] pb-4 dark:border-[#27272D]">
          <div>
            <p className="text-xs font-medium text-[#8A6D14] dark:text-[#E5C158]">
              GateArena Account
            </p>
            <h2
              id="auth-modal-title"
              className="mt-0.5 text-xl font-bold text-[#111111] dark:text-white"
            >
              {mode === 'login'
                ? 'Sign in to GateArena'
                : mode === 'register'
                ? 'Create Student Account'
                : 'Reset Password'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-[#525252] transition-colors hover:bg-[#F5F5F5] hover:text-[#111111] dark:text-[#A3A3A8] dark:hover:bg-[#1C1C22] dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {authModalReason && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-[#D4AF37]/50 bg-[#FAF6E8] px-3.5 py-2.5 text-xs font-medium text-[#111111] dark:border-[#D4AF37]/40 dark:bg-[#231F12] dark:text-[#F5F5F5]"
          >
            {authModalReason}
          </div>
        )}

        {mode !== 'forgot' && (
          <div className="mt-5">
            <button
              type="button"
              onClick={handleGoogle}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#E5E5E5] bg-white px-4 py-2.5 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#F5F5F5] disabled:opacity-50 dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:hover:bg-[#24242C]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
              Continue with Google
            </button>

            <div className="my-4 flex items-center gap-3 text-xs text-[#737373] dark:text-[#A3A3A8]">
              <div className="h-px flex-1 bg-[#E5E5E5] dark:bg-[#27272D]" />
              <span>or with student email</span>
              <div className="h-px flex-1 bg-[#E5E5E5] dark:bg-[#27272D]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-fullname"
                className="block text-xs font-medium text-[#525252] dark:text-[#A3A3A8]"
              >
                Full Name
              </label>
              <div className="relative mt-1">
                <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#737373]" />
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full rounded-lg border border-[#E5E5E5] bg-white py-2 pl-9 pr-3 text-sm text-[#111111] placeholder:text-[#A3A3A3] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-[#525252] dark:text-[#A3A3A8]"
            >
              Email Address
            </label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#737373]" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@institute.ac.in"
                className="w-full rounded-lg border border-[#E5E5E5] bg-white py-2 pl-9 pr-3 text-sm text-[#111111] placeholder:text-[#A3A3A3] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#525252] dark:text-[#A3A3A8]"
                >
                  Password
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setInfoMessage(null);
                    }}
                    className="text-xs font-medium text-[#8A6D14] hover:underline dark:text-[#E5C158]"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative mt-1">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#737373]" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-[#E5E5E5] bg-white py-2 pl-9 pr-3 text-sm text-[#111111] placeholder:text-[#A3A3A3] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
                />
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="auth-college"
                  className="block text-xs font-medium text-[#525252] dark:text-[#A3A3A8]"
                >
                  College / Institute
                </label>
                <div className="relative mt-1">
                  <GraduationCap className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#737373]" />
                  <input
                    id="auth-college"
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[#E5E5E5] bg-white py-2 pl-9 pr-3 text-sm text-[#111111] placeholder:text-[#A3A3A3] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white dark:placeholder:text-[#737373]"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="auth-year"
                  className="block text-xs font-medium text-[#525252] dark:text-[#A3A3A8]"
                >
                  Target GATE Year
                </label>
                <select
                  id="auth-year"
                  value={targetYear}
                  onChange={(e) => setTargetYear(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] dark:border-[#27272D] dark:bg-[#1C1C22] dark:text-white"
                >
                  <option value={2027}>GATE 2027</option>
                  <option value={2028}>GATE 2028</option>
                  <option value={2029}>GATE 2029</option>
                </select>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div className="rounded-lg border border-[#D4AF37]/40 bg-[#FAF6E8] px-3 py-2 text-xs text-[#111111] dark:bg-[#231F12] dark:text-[#F5F5F5]">
              {infoMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#262626] disabled:opacity-50 dark:bg-[#F5F5F5] dark:text-[#111111] dark:hover:bg-white"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'register'
              ? 'Create Account'
              : 'Request Recovery'}
            <ArrowRight className="h-4 w-4 text-[#D4AF37] dark:text-[#8A6D14]" />
          </button>
        </form>

        <div className="mt-4 border-t border-[#E5E5E5] pt-4 text-center text-xs text-[#525252] dark:border-[#27272D] dark:text-[#A3A3A8]">
          {mode === 'login' ? (
            <>
              New to GateArena?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfoMessage(null);
                }}
                className="font-semibold text-[#111111] underline decoration-[#D4AF37] underline-offset-4 dark:text-white"
              >
                Register Student Account
              </button>
            </>
          ) : (
            <>
              Already registered?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfoMessage(null);
                }}
                className="font-semibold text-[#111111] underline decoration-[#D4AF37] underline-offset-4 dark:text-white"
              >
                Sign In
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
