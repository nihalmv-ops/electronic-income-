import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiClientError } from '../services/apiClient';
import { authService } from '../services/authService';

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [isCheckingStatus, setIsCheckingStatus] = useState(true);
  const [adminExists, setAdminExists] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authService
      .getSignupStatus()
      .then((res) => {
        if (active) setAdminExists(res.adminExists);
      })
      .catch(() => {
        // Leave form usable; server still enforces single-admin rule on submit
      })
      .finally(() => {
        if (active) setIsCheckingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }
    if (!email.trim()) {
      setErrorMessage('Please enter a valid admin email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await signup({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      navigate('/dashboard', { replace: true });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
        if (error.status === 409) {
          setAdminExists(true);
        }
      } else {
        setErrorMessage('Unable to reach the server. Please verify the backend is running.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-zinc-950 text-zinc-100">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden w-5/12 flex-col justify-between border-r border-zinc-800 bg-gradient-to-br from-black via-zinc-950 to-zinc-900 p-12 lg:flex">
        <div>
          <div className="inline-flex items-center gap-3 rounded-xl border border-yellow-400/25 bg-yellow-400/10 px-4 py-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-yellow-400 text-zinc-950 shadow-sm">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-wide text-yellow-400">VOLTCARE SUITE</p>
              <p className="text-xs text-zinc-400">Electrical Service Manager</p>
            </div>
          </div>

          <h1 className="mt-12 text-3xl font-bold leading-tight tracking-tight text-white">
            Set up your <span className="text-yellow-400">Administrator Account</span> in one step.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-zinc-400">
            Register the primary business owner credentials for your Electrical Repair Business
            Management System.
          </p>
        </div>

        <div className="space-y-4 border-t border-zinc-800 pt-8">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-yellow-400" />
            <div>
              <p className="text-sm font-semibold text-white">Single-Business Security Policy</p>
              <p className="text-xs text-zinc-400">
                Only one primary administrator account is allowed per database to keep financial
                and payroll records locked down.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Signup Card */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Electrical Service Manager</h1>
              <p className="text-xs text-yellow-400">Admin Setup</p>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-card">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-white">Admin Sign Up</h2>
              <p className="mt-1.5 text-sm text-zinc-400">
                Create your primary administrator account for the dashboard.
              </p>
            </div>

            {isCheckingStatus ? (
              <div className="py-8 text-center text-sm text-zinc-400">
                Checking administrator setup status...
              </div>
            ) : adminExists ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3 rounded-xl border border-yellow-400/35 bg-yellow-400/10 p-4 text-sm text-yellow-200">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-yellow-400" />
                  <div>
                    <p className="font-semibold text-yellow-400">
                      Admin Account Already Registered
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                      This single-business workspace already has a registered administrator. Please
                      sign in with your existing credentials or use password recovery.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Link
                    to="/login"
                    className="flex flex-1 items-center justify-center rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300"
                  >
                    Go to Admin Sign In
                  </Link>
                  <Link
                    to="/forgot-password"
                    className="flex flex-1 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-yellow-400/40 hover:text-yellow-400"
                  >
                    Forgot Password
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {errorMessage && (
                  <div
                    role="alert"
                    className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="name"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Business Owner / Admin Name
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        id="name"
                        name="name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Nihal MV"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-sm text-zinc-100 placeholder-zinc-500 transition focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Admin Email
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@yourbusiness.com"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-sm text-zinc-100 placeholder-zinc-500 transition focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Password (min 8 characters)
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create strong password"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-11 text-sm text-zinc-100 placeholder-zinc-500 transition focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-yellow-400"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="confirmPassword"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                      <input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-11 text-sm text-zinc-100 placeholder-zinc-500 transition focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-yellow-400"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-bold text-zinc-950 shadow-sm transition hover:bg-yellow-300 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:ring-offset-zinc-900 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-950/30 border-t-zinc-950" />
                        Creating Admin Account...
                      </>
                    ) : (
                      'Create Admin Account'
                    )}
                  </button>
                </form>

                <p className="mt-5 border-t border-zinc-800 pt-4 text-center text-xs text-zinc-400">
                  Already have an admin account?{' '}
                  <Link
                    to="/login"
                    className="font-semibold text-yellow-400 hover:text-yellow-300 hover:underline"
                  >
                    Sign In
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
