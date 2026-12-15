import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { AdminAuthStatus, AuthUser, PageView } from '../types';
import { api, ApiError } from '../lib/api';

interface AuthViewsProps {
  mode: 'customer-login' | 'customer-register' | 'admin-login';
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onNavigate: (view: PageView) => void;
}

export function AuthViews({ mode, onAuthSuccess, onNavigate }: AuthViewsProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingAdminStatus, setLoadingAdminStatus] = useState(false);

  useEffect(() => {
    setError('');
    setPassword('');
    setShowPassword(false);

    if (mode === 'admin-login') {
      setLoadingAdminStatus(true);
      api
        .getAdminStatus()
        .then((status) => {
          setAdminStatus(status);
          if (!status.hasAdmin) {
            setName('Store Administrator');
            setEmail(status.defaultAdminEmail);
          } else {
            setEmail(status.defaultAdminEmail);
          }
        })
        .catch(() => {
          setAdminStatus({
            hasAdmin: true,
            envConfigured: false,
            defaultAdminEmail: 'admin@bgsperfume.local',
          });
        })
        .finally(() => setLoadingAdminStatus(false));
    } else {
      setName('');
      setEmail('');
    }
  }, [mode]);

  const isFirstRunAdminSetup =
    mode === 'admin-login' && adminStatus !== null && !adminStatus.hasAdmin;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'customer-register') {
        const res = await api.registerCustomer({ name, email, password });
        onAuthSuccess(res.user, res.token);
      } else if (mode === 'customer-login') {
        const res = await api.loginCustomer({ email, password });
        onAuthSuccess(res.user, res.token);
      } else if (isFirstRunAdminSetup) {
        const res = await api.claimAdmin({ name, email, password });
        onAuthSuccess(res.user, res.token);
      } else {
        const res = await api.loginAdmin({ email, password });
        onAuthSuccess(res.user, res.token);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const eyebrow =
    mode === 'customer-register'
      ? 'Join BGS'
      : mode === 'customer-login'
        ? 'Customer account'
        : isFirstRunAdminSetup
          ? 'First-run administrator setup'
          : 'Private access';

  const heading =
    mode === 'customer-register'
      ? 'Create your account.'
      : mode === 'customer-login'
        ? 'Welcome back.'
        : isFirstRunAdminSetup
          ? 'Claim admin access.'
          : 'Admin sign in.';

  const subtitle =
    mode === 'customer-register'
      ? 'Register to place orders, manage delivery details, and contact support.'
      : mode === 'customer-login'
        ? 'Sign in to place orders, track shipments, and manage your profile.'
        : isFirstRunAdminSetup
          ? 'No administrator password is configured yet. Create the store owner account below to lock admin access.'
          : 'Authorized store administrators only. Access is verified on the server.';

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[500px] rounded-2xl border border-line bg-paper p-7 shadow-sm sm:p-11">
        <p className="text-xs font-semibold tracking-[0.22em] text-gold">{eyebrow}</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight text-ink">
          {heading}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">{subtitle}</p>

        {loadingAdminStatus ? (
          <div className="mt-8 space-y-4">
            <div className="h-11 animate-pulse rounded-lg bg-sand/70" />
            <div className="h-11 animate-pulse rounded-lg bg-sand/70" />
            <div className="h-11 animate-pulse rounded-lg bg-sand/70" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-crimson/30 bg-crimson/5 px-4 py-3 text-sm font-medium text-crimson"
              >
                {error}
              </div>
            )}

            {(mode === 'customer-register' || isFirstRunAdminSetup) && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-ink">
                  {isFirstRunAdminSetup ? 'Administrator name' : 'Full name'}
                </label>
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isFirstRunAdminSetup ? 'Store Administrator' : 'Your full name'}
                  className="mt-2 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-ink">
                {mode === 'admin-login' ? 'Admin email address' : 'Email address'}
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete={mode === 'admin-login' ? 'username' : 'email'}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  mode === 'admin-login' ? 'admin@bgsperfume.local' : 'you@example.com'
                }
                className="mt-2 min-h-[44px] w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-ink">
                {isFirstRunAdminSetup ? 'Choose admin password' : 'Password'}
              </label>
              <div className="relative mt-2">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'customer-register' || isFirstRunAdminSetup
                      ? 'new-password'
                      : 'current-password'
                  }
                  required
                  minLength={mode === 'customer-register' || isFirstRunAdminSetup ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="min-h-[44px] w-full rounded-lg border border-line bg-white py-2.5 pl-3.5 pr-11 text-sm text-ink placeholder:text-muted/70"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1 top-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-muted hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {(mode === 'customer-register' || isFirstRunAdminSetup) && (
                <p className="mt-1.5 text-xs text-muted">
                  At least 8 characters. Stored securely with per-user salted hashing.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] w-full cursor-pointer rounded-lg bg-ink px-5 py-3 text-sm font-semibold text-paper transition-colors duration-150 hover:bg-gold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'customer-register'
                  ? 'Create Account'
                  : mode === 'customer-login'
                    ? 'Sign In'
                    : isFirstRunAdminSetup
                      ? 'Create Admin Account'
                      : 'Access Admin Suite'}
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-line pt-5 text-sm text-muted">
          {mode === 'customer-login' && (
            <p>
              New to BGS Perfume?{' '}
              <button
                type="button"
                onClick={() => onNavigate('customer-register')}
                className="cursor-pointer font-semibold text-gold hover:text-gold-hover hover:underline"
              >
                Create an account
              </button>
            </p>
          )}
          {mode === 'customer-register' && (
            <p>
              Already registered?{' '}
              <button
                type="button"
                onClick={() => onNavigate('customer-login')}
                className="cursor-pointer font-semibold text-gold hover:text-gold-hover hover:underline"
              >
                Sign in
              </button>
            </p>
          )}
          {mode === 'admin-login' && (
            <p className="text-xs leading-relaxed text-muted">
              {isFirstRunAdminSetup
                ? 'This one-time setup locks automatically once claimed. You can also set BGS_ADMIN_PASSWORD in server environment secrets.'
                : 'Admin permissions are enforced server-side. Never share store administrator credentials.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
