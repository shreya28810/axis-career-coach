import {
  ArrowRight,
  BookOpen,
  Bot,
  ClipboardCheck,
  Compass,
  MessageSquare,
  Scale,
} from 'lucide-react';
import React from 'react';
import type { DashboardSummary } from '../types/axis';
import { LoadingSkeleton } from './CommonUI';
import type { WorkspaceView } from './SidebarLayout';

interface DashboardViewProps {
  summary: DashboardSummary | null;
  loading: boolean;
  onNavigate: (view: WorkspaceView) => void;
}

export function DashboardView({
  summary,
  loading,
  onNavigate,
}: DashboardViewProps) {
  if (loading || !summary) {
    return <LoadingSkeleton rows={4} />;
  }

  const {
    user,
    resumeSummary,
    skillProvenanceCounts,
    latestCareers,
    latestRealityCheck,
    assessments,
    activeRoadmap,
    interviews,
    nextSteps,
  } = summary;

  const completedAssessments = assessments.filter(
    (a) => a.status === 'completed' && a.scorePercent !== null
  );
  const avgScore =
    completedAssessments.length > 0
      ? Math.round(
          completedAssessments.reduce(
            (acc, curr) => acc + (curr.scorePercent || 0),
            0
          ) / completedAssessments.length
        )
      : null;

  const gapCounts = latestRealityCheck
    ? {
        existing: latestRealityCheck.skillBreakdown.filter(
          (s) => s.status === 'existing'
        ).length,
        weak: latestRealityCheck.skillBreakdown.filter(
          (s) => s.status === 'weak'
        ).length,
        missing: latestRealityCheck.skillBreakdown.filter(
          (s) => s.status === 'missing'
        ).length,
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Greeting & Real Saved Readiness Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {user.category === 'beginner'
                ? 'Beginner Track'
                : 'Placement Aspirant Track'}{' '}
              · {user.profile.degree || 'Student'}
              {user.profile.branch ? ` (${user.profile.branch})` : ''} ·{' '}
              <span className="font-mono tabular-nums">
                {user.profile.dailyPrepMinutes} min/day
              </span>
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#0B192C]">
              Welcome back, {user.profile.fullName || user.email}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Target role:{' '}
              <strong className="font-semibold text-[#0B192C]">
                {user.selectedRole || 'Not selected yet — explore roles below'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#0B192C] transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Bot className="h-4 w-4 text-teal-700" />
              Coach Agent
            </button>

            <button
              type="button"
              onClick={() => onNavigate('careers')}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 whitespace-nowrap"
            >
              <Compass className="h-4 w-4" />
              {latestCareers ? 'Review Career Paths' : 'Discover Careers'}
            </button>
          </div>
        </div>

        {/* 4-Column Factual KPI Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 lg:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Verified Skills (SkillProof)</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {skillProvenanceCounts.assessmentDemonstrated}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Self-reported: {skillProvenanceCounts.selfReported} · Resume:{' '}
              {skillProvenanceCounts.resumeMentioned}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">SkillProof Average</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0B192C] tabular-nums">
              {avgScore !== null ? `${avgScore}%` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {completedAssessments.length} completed assessment
              {completedAssessments.length === 1 ? '' : 's'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Roadmap Progress</p>
            <p className="mt-1 font-mono text-2xl font-bold text-teal-700 tabular-nums">
              {activeRoadmap ? `${activeRoadmap.completionPercent}%` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeRoadmap
                ? `${activeRoadmap.completedTasks}/${activeRoadmap.totalTasks} tasks · ${activeRoadmap.durationDays}d plan`
                : 'No active roadmap'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Mock Interviews</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#0B192C] tabular-nums">
              {interviews.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {resumeSummary
                ? `Resume saved (${resumeSummary.extractedSkillCount} skills)`
                : 'Resume optional (not uploaded)'}
            </p>
          </div>
        </div>
      </section>

      {/* Suggested Next Steps + Active Roadmap */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="font-display text-base font-bold text-[#0B192C]">
            Suggested Next Steps
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Generated dynamically from your saved AXIS activity.
          </p>

          <div className="mt-4 divide-y divide-slate-100">
            {nextSteps.length > 0 ? (
              nextSteps.map((step) => (
                <div
                  key={step.title}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#0B192C]">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {step.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(step.targetView)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    {step.actionLabel}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-600">
                You have started every core AXIS module. Continue checking off
                roadmap milestones and practicing mock interviews.
              </p>
            )}
          </div>
        </section>

        {/* Active Learning Progress */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B192C]">
              Active Learning Roadmap
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('roadmap')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Open Roadmap
            </button>
          </div>

          {activeRoadmap ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-sm font-semibold text-[#0B192C]">
                  {activeRoadmap.roleTitle}
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  {activeRoadmap.durationDays}-day plan ·{' '}
                  {activeRoadmap.completedTasks} / {activeRoadmap.totalTasks}{' '}
                  tasks complete ({activeRoadmap.completionPercent}%)
                </p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-teal-600"
                    style={{ width: `${activeRoadmap.completionPercent}%` }}
                  />
                </div>
              </div>

              {activeRoadmap.nextTask ? (
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold text-slate-500">
                    Up Next ({activeRoadmap.nextTask.dayLabel})
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#0B192C]">
                    {activeRoadmap.nextTask.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {activeRoadmap.nextTask.objective}
                  </p>
                </div>
              ) : (
                <p className="text-xs font-medium text-emerald-700">
                  All tasks completed in this roadmap. Generate a next-stage
                  plan when ready.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-6 text-center">
              <BookOpen className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs text-slate-600">
                No study roadmap generated yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="mt-3 rounded-lg bg-[#0B192C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132540]"
              >
                Create 7 / 30 / 60-Day Plan
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Career Recommendations + Skill Gaps */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B192C]">
              Career Recommendations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('careers')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              View All
            </button>
          </div>

          {latestCareers && latestCareers.recommendations.length > 0 ? (
            <div className="mt-4 divide-y divide-slate-100">
              {latestCareers.recommendations.slice(0, 4).map((rec) => (
                <div key={rec.title} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0B192C]">
                      {rec.title}
                    </p>
                    <span className="text-xs capitalize text-slate-500">
                      {rec.category}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                    {rec.fitReasoning}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6 text-center">
              <Compass className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs text-slate-600">
                Run AI Career Discovery to explore technical and non-technical
                roles.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B192C]">
              Latest Skill Gap Check
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reality-check')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Open Reality Check
            </button>
          </div>

          {latestRealityCheck && gapCounts ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-sm font-semibold text-[#0B192C]">
                  {latestRealityCheck.roleTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {latestRealityCheck.summary}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <span className="text-slate-500">Existing</span>
                  <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                    {gapCounts.existing}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Weak</span>
                  <p className="font-mono text-lg font-semibold text-amber-700 tabular-nums">
                    {gapCounts.weak}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Missing</span>
                  <p className="font-mono text-lg font-semibold text-red-700 tabular-nums">
                    {gapCounts.missing}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 text-center">
              <Scale className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs text-slate-600">
                Run a Career Reality Check to uncover missing and unverified
                skills.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Assessment History + Mock Interview History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B192C]">
              SkillProof Assessment History
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('skillproof')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Take Assessment
            </button>
          </div>

          {assessments.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2 font-semibold">Role</th>
                    <th className="pb-2 font-semibold">Status</th>
                    <th className="pb-2 text-right font-semibold">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assessments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 font-medium text-[#0B192C]">
                        {a.roleTitle}
                      </td>
                      <td className="py-2.5 capitalize text-slate-600">
                        {a.status.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-teal-700 tabular-nums">
                        {a.scorePercent !== null ? `${a.scorePercent}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-6 text-center">
              <ClipboardCheck className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs text-slate-600">
                No SkillProof assessments taken yet.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#0B192C]">
              Recent Mock Interviews
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('interview')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Practice Now
            </button>
          </div>

          {interviews.length > 0 ? (
            <div className="mt-4 divide-y divide-slate-100">
              {interviews.map((iv) => (
                <div
                  key={iv.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0B192C]">
                      {iv.roleTitle}
                    </p>
                    <p className="capitalize text-slate-500">
                      {iv.interviewType} interview ·{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(iv.createdAt).toLocaleDateString()}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-700 tabular-nums">
                    {iv.answeredCount}/{iv.totalCount} answered
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-6 text-center">
              <MessageSquare className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs text-slate-600">
                No mock interviews completed yet.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
