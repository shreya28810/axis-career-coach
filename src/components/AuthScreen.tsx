import { ArrowRight, Lock, Mail, User } from 'lucide-react';
import React, { useState } from 'react';
import { api, ApiError, setAuthToken } from '../lib/api';
import type { AuthUser, StudentCategory, SystemStatus } from '../types/axis';
import { AxisLogo } from './AxisLogo';
import { InlineErrorAlert, SetupGuidePanel } from './CommonUI';

interface AuthScreenProps {
  systemStatus: SystemStatus | null;
  checkingStatus: boolean;
  onRecheckStatus: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthScreen({
  systemStatus,
  checkingStatus,
  onRecheckStatus,
  onAuthenticated,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [category, setCategory] = useState<StudentCategory>('beginner');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dbBlocked = systemStatus !== null && !systemStatus.mongodb.connected;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const res = await api.register({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          category,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await api.login({
          email: email.trim(),
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to complete request. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-6 py-12 sm:px-10">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <div className="flex flex-col items-start">
          <AxisLogo variant="dark" showTagline size="lg" />
        </div>

        <SetupGuidePanel
          status={systemStatus}
          checking={checkingStatus}
          onRecheck={onRecheckStatus}
          compact
        />

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#0B192C]">
                  {mode === 'register'
                    ? 'Create your student account'
                    : 'Sign in to AXIS'}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {mode === 'register'
                    ? 'Your profile, assessments, and roadmaps save securely to MongoDB Atlas.'
                    : 'Continue your career readiness plan and saved progress.'}
                </p>
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'register'
                      ? 'bg-white text-[#0B192C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    mode === 'login'
                      ? 'bg-white text-[#0B192C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {error && (
                <InlineErrorAlert
                  message={error}
                  onDismiss={() => setError(null)}
                />
              )}

              {mode === 'register' && (
                <>
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Full Name
                    </label>
                    <div className="relative mt-1.5">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        minLength={2}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Ananya Sharma"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-medium text-slate-800">
                      Current Stage (both tracks unlock all features)
                    </span>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setCategory('beginner')}
                        className={`rounded-lg border p-3.5 text-left transition-colors ${
                          category === 'beginner'
                            ? 'border-teal-600 bg-teal-50/60'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-semibold text-[#0B192C]">
                          Beginner
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Exploring careers, building core foundations, or
                          starting without a resume.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCategory('placement_aspirant')}
                        className={`rounded-lg border p-3.5 text-left transition-colors ${
                          category === 'placement_aspirant'
                            ? 'border-teal-600 bg-teal-50/60'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-semibold text-[#0B192C]">
                          Placement Aspirant
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Preparing for campus placements, skill gaps, and mock
                          interviews.
                        </p>
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium text-slate-800"
                >
                  College or Personal Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@college.edu"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-slate-800"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'register'
                        ? 'Minimum 8 characters'
                        : 'Enter your password'
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || dbBlocked}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B192C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#132540] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {submitting
                  ? mode === 'register'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : mode === 'register'
                  ? 'Create Account & Start Onboarding'
                  : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4" />
              </button>

              {dbBlocked && (
                <p className="text-center text-xs text-amber-800">
                  Configure <code className="font-mono">MONGODB_URI</code> above
                  and click Re-check Connections to register or sign in.
                </p>
              )}
            </form>
        </div>
      </div>
    </div>
  );
}
