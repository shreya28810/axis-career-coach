import {
  ArrowRight,
  Check,
  Compass,
  RefreshCw,
  Scale,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type {
  AuthUser,
  CareerDiscoveryRecord,
  CareerRoleRecommendation,
} from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';

interface CareerDiscoveryViewProps {
  user: AuthUser;
  groqConfigured: boolean;
  onRoleSelected: (role: string, user?: AuthUser) => void;
  onNavigateToRealityCheck: (role: string) => void;
  onNotify: (msg: string) => void;
}

export function CareerDiscoveryView({
  user,
  groqConfigured,
  onRoleSelected,
  onNavigateToRealityCheck,
  onNotify,
}: CareerDiscoveryViewProps) {
  const [discovery, setDiscovery] = useState<CareerDiscoveryRecord | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [selectingRole, setSelectingRole] = useState<string | null>(null);
  const [filter, setFilter] = useState<
    'all' | 'technical' | 'non-technical' | 'hybrid'
  >('all');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getCareers()
      .then((res) => {
        if (active) setDiscovery(res.discovery);
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load saved career recommendations.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleGenerate() {
    setError(null);
    setGenerating(true);
    try {
      const res = await api.discoverCareers();
      setDiscovery(res.discovery);
      if (res.selectedRole) {
        onRoleSelected(res.selectedRole);
      }
      onNotify('Career recommendations generated and saved.');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to generate career recommendations.'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleSelectRole(roleTitle: string, openRealityCheck = false) {
    setSelectingRole(roleTitle);
    setError(null);
    try {
      const res = await api.selectCareerRole(roleTitle);
      onRoleSelected(res.selectedRole, res.user);
      onNotify(`Target role set to ${roleTitle}.`);
      if (openRealityCheck) {
        onNavigateToRealityCheck(roleTitle);
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to save target role.'
      );
    } finally {
      setSelectingRole(null);
    }
  }

  const filteredRoles: CareerRoleRecommendation[] =
    discovery?.recommendations.filter((r) =>
      filter === 'all' ? true : r.category === filter
    ) || [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl font-bold text-[#0B192C]">
              AI Career Discovery
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Explore technical, hybrid, and non-technical roles matched to your
              actual academic background, interests, and verified SkillProof
              results.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating || !groqConfigured}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`}
            />
            {generating
              ? 'Analyzing Profile...'
              : discovery
              ? 'Refresh Recommendations'
              : 'Discover Suitable Roles'}
          </button>
        </div>

        {!groqConfigured && (
          <p className="mt-3 text-xs font-medium text-amber-800">
            Configure <code className="font-mono">GROQ_API_KEY</code> in server
            secrets to run live career discovery.
          </p>
        )}

        {error && (
          <div className="mt-4">
            <InlineErrorAlert
              message={error}
              onDismiss={() => setError(null)}
            />
          </div>
        )}
      </section>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : !discovery ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Compass className="mx-auto h-8 w-8 text-teal-700" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            No career recommendations yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Click &ldquo;Discover Suitable Roles&rdquo; to evaluate your saved
            profile ({user.profile.degree || 'Student'} ·{' '}
            {user.profile.interests.length} interests) and explore realistic
            entry-level paths.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-sm leading-relaxed text-slate-700">
                <strong className="font-semibold text-[#0B192C]">
                  Why these roles fit you:{' '}
                </strong>
                {discovery.reasoningSummary}
              </p>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'All Roles' },
                  { id: 'technical', label: 'Technical' },
                  { id: 'hybrid', label: 'Hybrid' },
                  { id: 'non-technical', label: 'Non-Technical' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    filter === tab.id
                      ? 'bg-white text-[#0B192C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-5">
            {filteredRoles.map((role) => {
              const isSelected =
                user.selectedRole.toLowerCase() === role.title.toLowerCase();

              return (
                <article
                  key={role.title}
                  className={`rounded-xl border bg-white p-6 transition-colors ${
                    isSelected ? 'border-teal-600' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold capitalize text-teal-800">
                          {role.category}
                        </span>
                        {isSelected && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#0B192C]">
                              Active Target Role
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-bold text-[#0B192C]">
                        {role.title}
                      </h2>
                      <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">
                        {role.overview}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={selectingRole === role.title}
                        onClick={() => handleSelectRole(role.title, false)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'border border-teal-600 bg-teal-50 text-teal-900'
                            : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                        {isSelected ? 'Target Role Active' : 'Set as Target'}
                      </button>

                      <button
                        type="button"
                        disabled={selectingRole === role.title}
                        onClick={() => handleSelectRole(role.title, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#132540] whitespace-nowrap shrink-0"
                      >
                        <Scale className="h-3.5 w-3.5" />
                        Reality Check
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-slate-700">
                    <span className="font-semibold text-[#0B192C]">
                      Fit reasoning:{' '}
                    </span>
                    {role.fitReasoning}
                  </p>

                  <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-500">
                        Required Skills
                      </h3>
                      <ul className="mt-2 space-y-1 text-sm text-slate-800">
                        {role.requiredSkills.map((s) => (
                          <li key={s}>• {s}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold text-slate-500">
                        Typical Responsibilities
                      </h3>
                      <ul className="mt-2 space-y-1 text-sm text-slate-700">
                        {role.responsibilities.map((r) => (
                          <li key={r}>• {r}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold text-slate-500">
                        Learning Prerequisites
                      </h3>
                      <ul className="mt-2 space-y-1 text-sm text-slate-700">
                        {role.prerequisites.map((p) => (
                          <li key={p}>• {p}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h3 className="text-xs font-semibold text-slate-500">
                        Career Progression
                      </h3>
                      <ol className="mt-2 space-y-1 text-sm text-slate-700">
                        {role.careerProgression.map((step, i) => (
                          <li key={step}>
                            <span className="font-mono text-xs text-slate-400 tabular-nums">
                              0{i + 1}.
                            </span>{' '}
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <p className="mt-5 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
                    <strong className="font-semibold text-slate-800">
                      Starting guidance:{' '}
                    </strong>
                    {role.beginnerFriendlyNote}
                  </p>
                </article>
              );
            })}
          </div>

          <AiGuidanceNote note={discovery.responsibleAiNote} />
        </div>
      )}
    </div>
  );
}
