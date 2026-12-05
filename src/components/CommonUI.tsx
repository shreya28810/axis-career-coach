import {
  AlertCircle,
  CheckCircle2,
  Database,
  Info,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import React from 'react';
import type { SystemStatus } from '../types/axis';

export function AiGuidanceNote({
  note,
  label = 'AI-Generated Guidance',
}: {
  note?: string;
  label?: string;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
      <div>
        <span className="font-semibold text-slate-800">{label}: </span>
        {note ||
          'Generated live from your saved profile and activity. Suggestions are educational coaching guidance, not placement guarantees or verified hiring offers.'}
      </div>
    </div>
  );
}

export function InlineErrorAlert({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
        <span className="leading-relaxed">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="rounded p-1 text-red-700 hover:bg-red-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function ToastMessage({
  message,
  tone = 'success',
  onClose,
}: {
  message: string;
  tone?: 'success' | 'info';
  onClose: () => void;
}) {
  return (
    <div className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-lg">
      {tone === 'success' ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
      ) : (
        <Info className="h-4 w-4 shrink-0 text-teal-700" />
      )}
      <p className="text-sm font-medium text-slate-800">{message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close notification"
        className="ml-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-16 rounded-xl border border-slate-200 bg-slate-100/70"
        />
      ))}
    </div>
  );
}

export function SetupGuidePanel({
  status,
  checking,
  onRecheck,
  compact = false,
}: {
  status: SystemStatus | null;
  checking: boolean;
  onRecheck: () => void;
  compact?: boolean;
}) {
  if (!status || status.ready) return null;

  const mongoMissing = !status.mongodb.connected;
  const groqMissing = !status.groq.configured;

  return (
    <section className="rounded-xl border border-amber-300/80 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-amber-800">
            External Configuration Required
          </p>
          <h2 className="mt-1 font-display text-lg font-bold text-[#0B192C]">
            Connect MongoDB Atlas &amp; Groq API to Activate Live Features
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            AXIS never pretends an unconfigured service works or falls back to
            fake AI answers or browser localStorage. Add the missing server
            secrets below in your environment settings, then re-check.
          </p>
        </div>

        <button
          type="button"
          onClick={onRecheck}
          disabled={checking}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking...' : 'Re-check Connections'}
        </button>
      </div>

      <div
        className={`mt-5 grid gap-4 ${
          compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'
        }`}
      >
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#0B192C]">
              <Database className="h-4 w-4 text-slate-700" />
              MongoDB Atlas (MONGODB_URI)
            </div>
            <span
              className={`text-xs font-semibold ${
                status.mongodb.connected ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {status.mongodb.connected ? 'Connected' : status.mongodb.statusLabel}
            </span>
          </div>
          {mongoMissing ? (
            <div className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
              {status.mongodb.error && (
                <p className="font-medium text-red-700">{status.mongodb.error}</p>
              )}
              <ol className="list-decimal space-y-1 pl-4">
                <li>
                  Create a free M0 cluster in MongoDB Atlas and add a database
                  user.
                </li>
                <li>
                  Under Network Access, allow access from your server IP (or{' '}
                  <code className="font-mono text-slate-800">0.0.0.0/0</code> for
                  cloud preview).
                </li>
                <li>
                  Set secret <code className="font-mono text-slate-800">MONGODB_URI</code>{' '}
                  with your SRV connection string.
                </li>
              </ol>
            </div>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              MongoDB Atlas is connected and ready for user accounts and student
              records.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#0B192C]">
              <Sparkles className="h-4 w-4 text-teal-700" />
              Groq API (GROQ_API_KEY)
            </div>
            <span
              className={`text-xs font-semibold ${
                status.groq.configured ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {status.groq.configured
                ? `Ready · ${status.groq.model}`
                : 'Not Configured'}
            </span>
          </div>
          {groqMissing ? (
            <div className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600">
              <ol className="list-decimal space-y-1 pl-4">
                <li>
                  Generate an API key from Groq Console (
                  <code className="font-mono text-slate-800">console.groq.com/keys</code>
                  ).
                </li>
                <li>
                  Add <code className="font-mono text-slate-800">GROQ_API_KEY</code>{' '}
                  in Settings → Secrets (never exposed to browser code).
                </li>
                <li>
                  Optional: set{' '}
                  <code className="font-mono text-slate-800">GROQ_MODEL</code>{' '}
                  (defaults to{' '}
                  <code className="font-mono text-slate-800">
                    {status.groq.model}
                  </code>
                  ).
                </li>
              </ol>
            </div>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Groq server key detected using model{' '}
              <span className="font-mono">{status.groq.model}</span>.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
