import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Scale,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type {
  AuthUser,
  RealityCheckRecord,
  SkillSource,
} from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';

const SOURCE_LABELS: Record<SkillSource, string> = {
  self_reported: 'Self-Reported',
  resume_mentioned: 'Resume-Mentioned',
  assessment_demonstrated: 'Assessment-Demonstrated',
};

interface RealityCheckViewProps {
  user: AuthUser;
  groqConfigured: boolean;
  onRoleUpdated: (role: string) => void;
  onGoToSkillProof: () => void;
  onGoToRoadmap: () => void;
  onNotify: (msg: string) => void;
}

export function RealityCheckView({
  user,
  groqConfigured,
  onRoleUpdated,
  onGoToSkillProof,
  onGoToRoadmap,
  onNotify,
}: RealityCheckViewProps) {
  const [roleInput, setRoleInput] = useState(
    user.selectedRole || 'Software Developer'
  );
  const [reports, setReports] = useState<RealityCheckRecord[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'existing' | 'weak' | 'missing'
  >('all');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user.selectedRole) {
      setRoleInput(user.selectedRole);
    }
  }, [user.selectedRole]);

  useEffect(() => {
    let active = true;
    api
      .getRealityChecks()
      .then((res) => {
        if (!active) return;
        setReports(res.reports);
        if (res.reports[0]) {
          setSelectedReportId(res.reports[0].id);
        }
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load reality check history.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = roleInput.trim();
    if (cleaned.length < 2) {
      setError('Enter or select a target role first.');
      return;
    }

    setError(null);
    setRunning(true);
    try {
      const res = await api.runRealityCheck(cleaned);
      setReports((prev) => [res.report, ...prev]);
      setSelectedReportId(res.report.id);
      onRoleUpdated(cleaned);
      onNotify(`Career Reality Check saved for ${cleaned}.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to generate reality check.'
      );
    } finally {
      setRunning(false);
    }
  }

  const activeReport =
    reports.find((r) => r.id === selectedReportId) || reports[0] || null;

  const filteredSkills =
    activeReport?.skillBreakdown.filter((item) =>
      statusFilter === 'all' ? true : item.status === statusFilter
    ) || [];

  const counts = activeReport
    ? {
        existing: activeReport.skillBreakdown.filter(
          (s) => s.status === 'existing'
        ).length,
        weak: activeReport.skillBreakdown.filter((s) => s.status === 'weak')
          .length,
        missing: activeReport.skillBreakdown.filter(
          (s) => s.status === 'missing'
        ).length,
      }
    : { existing: 0, weak: 0, missing: 0 };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-bold text-[#0B192C]">
            Career Reality Check
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Compare your actual saved evidence against entry-level requirements
            for any target role. AXIS strictly separates{' '}
            <strong className="font-semibold text-slate-800">
              Self-Reported
            </strong>{' '}
            skills,{' '}
            <strong className="font-semibold text-slate-800">
              Resume-Mentioned
            </strong>{' '}
            skills, and{' '}
            <strong className="font-semibold text-slate-800">
              Assessment-Demonstrated
            </strong>{' '}
            skills.
          </p>
        </div>

        <form
          onSubmit={handleRun}
          className="mt-5 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-[240px] flex-1">
            <label
              htmlFor="rc-role"
              className="block text-xs font-semibold text-slate-600"
            >
              Target Job Role
            </label>
            <input
              id="rc-role"
              type="text"
              value={roleInput}
              onChange={(e) => setRoleInput(e.target.value)}
              placeholder="e.g. Data Analyst, Backend Developer, Product Analyst"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={running || !groqConfigured}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${running ? 'animate-spin' : ''}`} />
            {running ? 'Comparing Skills...' : 'Run Reality Check'}
          </button>
        </form>

        {reports.length > 1 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span>Saved checks:</span>
            {reports.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReportId(rep.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeReport?.id === rep.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {rep.roleTitle}
              </button>
            ))}
          </div>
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
      ) : !activeReport ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Scale className="mx-auto h-8 w-8 text-teal-700" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            No reality check run yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Enter a role above and run your first Career Reality Check to see
            exactly which skills you have proven, which are only self-reported,
            and which are missing.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Summary Strip */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-xs text-slate-500">
                  Role Comparison · Generated{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(activeReport.generatedAt).toLocaleDateString()}
                  </span>
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#0B192C]">
                  {activeReport.roleTitle}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {activeReport.summary}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {activeReport.readinessObservation}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onGoToSkillProof}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 text-teal-700" />
                  Verify via SkillProof
                </button>
                <button
                  type="button"
                  onClick={onGoToRoadmap}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B192C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132540] whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Build Roadmap for Gaps
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-4 border-t border-slate-100 pt-5">
              <div>
                <p className="text-xs text-slate-500">Existing Skills</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                  {counts.existing}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Weak / Unverified</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                  {counts.weak}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Missing Skills</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                  {counts.missing}
                </p>
              </div>
            </div>
          </section>

          {/* Skill Provenance Table */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-bold text-[#0B192C]">
                Required Skill Matrix &amp; Evidence Sources
              </h3>

              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'existing', label: `Existing (${counts.existing})` },
                    { id: 'weak', label: `Weak (${counts.weak})` },
                    { id: 'missing', label: `Missing (${counts.missing})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-white text-[#0B192C] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                    <th className="px-6 py-3">Skill &amp; Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Evidence Provenance</th>
                    <th className="px-6 py-3">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSkills.map((item) => (
                    <tr key={item.skill} className="hover:bg-slate-50/60">
                      <td className="px-6 py-4 align-top">
                        <div className="font-semibold text-[#0B192C]">
                          {item.skill}
                        </div>
                        <div className="mt-0.5 text-xs capitalize text-slate-500">
                          {item.importance} requirement
                        </div>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            item.status === 'existing'
                              ? 'text-emerald-700'
                              : item.status === 'weak'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {item.status === 'existing'
                            ? 'Existing'
                            : item.status === 'weak'
                            ? 'Weak'
                            : 'Missing'}
                        </span>
                      </td>
                      <td className="px-4 py-4 align-top">
                        <div className="text-xs font-semibold text-slate-800">
                          {item.evidenceSources.length > 0
                            ? item.evidenceSources
                                .map((s) => SOURCE_LABELS[s])
                                .join(' · ')
                            : 'No Evidence Recorded Yet'}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {item.evidenceDetail}
                        </p>
                      </td>
                      <td className="px-6 py-4 align-top text-xs leading-relaxed text-slate-700">
                        {item.actionTip}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Verified Facts vs AI Suggestions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                Verified Facts from Your Saved Records
              </div>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                {activeReport.verifiedFacts.map((fact) => (
                  <li key={fact}>• {fact}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="text-xs font-semibold text-teal-800">
                AI Coaching Suggestions
              </div>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                {activeReport.aiSuggestions.map((tip) => (
                  <li key={tip}>• {tip}</li>
                ))}
              </ul>
            </section>
          </div>

          <AiGuidanceNote note={activeReport.responsibleAiNote} />
        </div>
      )}
    </div>
  );
}
