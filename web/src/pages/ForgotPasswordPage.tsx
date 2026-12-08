import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Zap,
} from 'lucide-react';
import { ApiClientError } from '../services/apiClient';
import { authService } from '../services/authService';

export function ForgotPasswordPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleRequestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setErrorMessage('Please enter your admin email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authService.requestPasswordReset(email.trim());
      setInfoMessage(
        `${response.message} (Expires in ${response.data.expiresInMinutes} minutes.)`
      );
      if (response.data.devResetToken) {
        setDevResetToken(response.data.devResetToken);
        setToken(response.data.devResetToken);
      }
      setStep('reset');
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Failed to request password reset. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!token.trim()) {
      setErrorMessage('Please enter the reset token.');
      return;
    }

    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirmation do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const message = await authService.resetPassword({
        token: token.trim(),
        newPassword,
      });
      navigate('/login', {
        replace: true,
        state: { resetSuccessMessage: message },
      });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Unable to reset password. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-yellow-400 text-zinc-950">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Electrical Service Manager</h1>
            <p className="text-xs text-yellow-400">Account Recovery</p>
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-card">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-white">
              {step === 'request' ? 'Forgot Admin Password' : 'Reset Your Password'}
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              {step === 'request'
                ? 'Enter your admin email address to generate a single-use password reset token.'
                : 'Enter the reset token and choose a strong new password (minimum 8 characters).'}
            </p>
          </div>

          {infoMessage && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
              <span>{infoMessage}</span>
            </div>
          )}

          {devResetToken && step === 'reset' && (
            <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <p className="font-semibold text-amber-300">
                Development Reset Token (No SMTP Configured)
              </p>
              <p className="mt-1 break-all font-mono">{devResetToken}</p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequestReset} className="space-y-5" noValidate>
              <div>
                <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium text-zinc-300">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@electricalservice.local"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Generating Reset Token...' : 'Request Reset Token'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setStep('reset');
                }}
                className="w-full text-center text-xs font-medium text-yellow-400 hover:underline"
              >
                Already have a reset token? Enter it here
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reset-token" className="mb-1.5 block text-sm font-medium text-zinc-300">
                  Reset Token
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="reset-token"
                    type="text"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-3.5 font-mono text-xs text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium text-zinc-300">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-11 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-sm font-medium text-zinc-300"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="confirm-password"
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Resetting Password...' : 'Reset Password'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setStep('request');
                }}
                className="w-full text-center text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                Request a new token
              </button>
            </form>
          )}

          <div className="mt-6 border-t border-zinc-800 pt-5">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-yellow-400 hover:text-yellow-300"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Admin Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
