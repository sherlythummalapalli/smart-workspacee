import { useEffect, useState } from 'react';
import { Eye, EyeOff, ChevronDown, ChevronUp, ArrowRight, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  apiForgotPassword,
  apiGetDirectory,
  apiLogin,
  apiResetPassword,
  ApiError,
} from '../lib/api';
import type { DirectoryUser, PublicUser } from '../types';
import { Modal } from './Modal';

interface LoginViewProps {
  onLoginSuccess: (token: string, user: PublicUser) => void;
}

export function LoginView({ onLoginSuccess }: LoginViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});

  const [directory, setDirectory] = useState<DirectoryUser[]>([]);
  const [showDirectory, setShowDirectory] = useState(false);

  // Forgot password modal state
  const [resetOpen, setResetOpen] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'confirm' | 'done'>('request');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetInfo, setResetInfo] = useState<string | null>(null);
  const [demoCode, setDemoCode] = useState<string | null>(null);

  useEffect(() => {
    apiGetDirectory()
      .then((res) => setDirectory(res.data))
      .catch(() => {
        // Non-blocking fallback
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    const nextErrors: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      nextErrors.identifier = 'Enter your email address or username.';
    }
    if (!password) {
      nextErrors.password = 'Enter your password.';
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const res = await apiLogin(identifier.trim(), password);
      onLoginSuccess(res.data.token, res.data.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  function prefillDemoAccount(user: DirectoryUser) {
    setIdentifier(user.username);
    setPassword(user.role === 'ADMIN' ? 'Admin@123' : 'Emp@123');
    setErrorMessage(null);
    setFieldErrors({});
  }

  function openForgotPassword() {
    setResetOpen(true);
    setResetStep('request');
    setResetIdentifier(identifier.trim());
    setResetCode('');
    setNewPassword('');
    setResetError(null);
    setResetInfo(null);
    setDemoCode(null);
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setResetError(null);
    if (!resetIdentifier.trim()) {
      setResetError('Enter your registered email or username.');
      return;
    }
    setResetLoading(true);
    try {
      const res = await apiForgotPassword(resetIdentifier.trim());
      setResetInfo(res.data.message);
      setDemoCode(res.data.demoVerificationCode || null);
      setResetStep('confirm');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to start password reset.');
    } finally {
      setResetLoading(false);
    }
  }

  async function handleConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    setResetError(null);
    if (!/^\d{6}$/.test(resetCode.trim())) {
      setResetError('Enter the 6-digit verification code.');
      return;
    }
    if (newPassword.length < 6) {
      setResetError('New password must be at least 6 characters long.');
      return;
    }
    setResetLoading(true);
    try {
      const res = await apiResetPassword(resetIdentifier.trim(), resetCode.trim(), newPassword);
      setResetInfo(res.data.message);
      setResetStep('done');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Architectural Panel */}
      <div className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative bg-slate-900 overflow-hidden">
        <img
          src="/src/assets/images/workspace_login_hero_1797704211681.jpg"
          alt="Modern corporate workspace meeting room"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/35"
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 text-white w-full">
          <div>
            <p className="font-display text-lg font-semibold tracking-tight text-white">
              Smart Workspace
            </p>
          </div>
          <div className="max-w-lg">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold tracking-tight leading-tight text-white">
              Task allocation built for single-owner accountability.
            </h1>
            <p className="mt-4 text-base text-slate-200 leading-relaxed">
              Publish team tasks once, prevent duplicate claims through atomic assignment locking, and preserve complete audit history from selection through completion.
            </p>
            <div className="mt-8 pt-6 border-t border-white/20 grid grid-cols-3 gap-6">
              <div>
                <p className="font-mono-data text-xl font-semibold text-white">10</p>
                <p className="mt-1 text-xs text-slate-300">Initial tasks</p>
              </div>
              <div>
                <p className="font-mono-data text-xl font-semibold text-white">5</p>
                <p className="mt-1 text-xs text-slate-300">Team accounts</p>
              </div>
              <div>
                <p className="font-mono-data text-xl font-semibold text-white">1:1</p>
                <p className="mt-1 text-xs text-slate-300">Exclusive lock</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-7 xl:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <p className="font-display text-xl font-semibold tracking-tight text-slate-900">
              Smart Workspace
            </p>
            <p className="mt-1 text-sm text-slate-500">Task Allocation &amp; Tracking</p>
          </div>

          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Sign in to your workspace
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Administrators and employees sign in with their assigned credentials.
            </p>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-6 flex items-start gap-2.5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Email or username
              </label>
              <input
                id="login-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
                }}
                placeholder="admin or ananya@smartworkspace.com"
                className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 ${
                  fieldErrors.identifier ? 'border-red-400' : 'border-slate-300'
                }`}
              />
              {fieldErrors.identifier ? (
                <p className="mt-1.5 text-xs text-red-600">{fieldErrors.identifier}</p>
              ) : null}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-slate-800"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={openForgotPassword}
                  className="text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder="Enter your password"
                  className={`w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border rounded-lg text-slate-900 placeholder:text-slate-400 ${
                    fieldErrors.password ? 'border-red-400' : 'border-slate-300'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="mt-1.5 text-xs text-red-600">{fieldErrors.password}</p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium rounded-lg whitespace-nowrap"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
              {!submitting ? <ArrowRight className="w-4 h-4" /> : null}
            </button>
          </form>

          {/* Collapsible Sample Workspace Accounts */}
          <div className="mt-8 pt-6 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowDirectory((prev) => !prev)}
              className="w-full flex items-center justify-between text-left text-sm font-medium text-slate-700 hover:text-slate-900 py-1"
            >
              <span>Sample workspace accounts</span>
              {showDirectory ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {showDirectory ? (
              <div className="mt-3 border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                {directory.map((u) => (
                  <button
                    key={u.username}
                    type="button"
                    onClick={() => prefillDemoAccount(u)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{u.fullName}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {u.username} · {u.role === 'ADMIN' ? 'Admin' : 'Employee'}
                      </p>
                    </div>
                    <span className="font-mono-data text-xs text-blue-700 shrink-0">
                      Use account
                    </span>
                  </button>
                ))}
                <div className="px-3.5 py-2 bg-slate-50 text-xs text-slate-500">
                  Starter demo passwords: <span className="font-mono-data text-slate-700">Admin@123</span> (Admin) · <span className="font-mono-data text-slate-700">Emp@123</span> (Employees)
                </div>
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Includes 1 Admin and 5 Employee accounts ready for role and concurrency testing.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset your password"
        subtitle="Verify your account with a 6-digit code to set a new password."
      >
        {resetStep === 'request' ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            {resetError ? (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{resetError}</span>
              </div>
            ) : null}
            <div>
              <label htmlFor="reset-id" className="block text-sm font-medium text-slate-800 mb-1.5">
                Registered email or username
              </label>
              <input
                id="reset-id"
                type="text"
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                placeholder="e.g. ananya or ananya@smartworkspace.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resetLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg"
              >
                {resetLoading ? 'Generating...' : 'Request code'}
              </button>
            </div>
          </form>
        ) : resetStep === 'confirm' ? (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            {resetInfo ? (
              <div className="px-3.5 py-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700">
                <p>{resetInfo}</p>
                {demoCode ? (
                  <p className="mt-2 font-mono-data text-base font-semibold text-slate-900 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-blue-600" />
                    <span>Code: {demoCode}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
            {resetError ? (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{resetError}</span>
              </div>
            ) : null}
            <div>
              <label htmlFor="reset-code" className="block text-sm font-medium text-slate-800 mb-1.5">
                Verification code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit code"
                className="w-full px-3.5 py-2.5 text-sm font-mono-data border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="reset-new-pw" className="block text-sm font-medium text-slate-800 mb-1.5">
                New password
              </label>
              <input
                id="reset-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetStep('request')}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={resetLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg"
              >
                {resetLoading ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{resetInfo}</span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIdentifier(resetIdentifier);
                  setPassword('');
                  setResetOpen(false);
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                Return to sign in
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
