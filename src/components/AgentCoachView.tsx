import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Play,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { AgentRunRecord, AuthUser } from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';
import type { WorkspaceView } from './SidebarLayout';

interface AgentCoachViewProps {
  user: AuthUser;
  aiConfigured: boolean;
  onAgentCompleted: (updatedUser: AuthUser) => void;
  onNavigate: (view: WorkspaceView) => void;
  onNotify: (msg: string) => void;
}

export function AgentCoachView({
  user,
  aiConfigured,
  onAgentCompleted,
  onNavigate,
  onNotify,
}: AgentCoachViewProps) {
  const [goal, setGoal] = useState('');
  const [runs, setRuns] = useState<AgentRunRecord[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeRole = user.selectedRole || 'my best-fit role';

  const quickMissions = [
    {
      label: 'Full gap audit + 7-day sprint',
      prompt: `Run a Career Reality Check for ${activeRole} and build a focused 7-day learning roadmap to close my top skill gaps.`,
    },
    {
      label: 'Discover roles for my profile',
      prompt:
        'Discover suitable technical and non-technical career roles based on my saved profile and interests.',
    },
    {
      label: 'Prep assessment + HR interview',
      prompt: `Create a SkillProof assessment for ${activeRole} and start an HR mock interview session so I can practice right away.`,
    },
    {
      label: 'Readiness strategy check',
      prompt:
        'Review my saved skills, assessment history, and roadmap progress, and advise me on the smartest priorities for this week without creating new plans yet.',
    },
  ];

  useEffect(() => {
    let active = true;
    api
      .getAgentRuns()
      .then((res) => {
        if (!active) return;
        setRuns(res.runs);
        if (res.runs[0]) setSelectedRunId(res.runs[0].id);
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load previous agent runs.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function executeGoal(promptText: string) {
    const trimmed = promptText.trim();
    if (trimmed.length < 5) {
      setError('Enter a goal of at least 5 characters for the Coach Agent.');
      return;
    }

    setError(null);
    setRunning(true);
    try {
      const res = await api.runAgentGoal(trimmed);
      setRuns((prev) => [res.run, ...prev]);
      setSelectedRunId(res.run.id);
      setGoal('');
      onAgentCompleted(res.user);
      const completedTools = res.run.steps.filter(
        (s) => s.status === 'completed'
      ).length;
      onNotify(
        completedTools > 0
          ? `Coach Agent completed ${completedTools} autonomous action${
              completedTools === 1 ? '' : 's'
            }.`
          : 'Coach Agent analysis ready.'
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not complete the agent run. Please retry.'
      );
    } finally {
      setRunning(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    executeGoal(goal);
  }

  const activeRun =
    runs.find((r) => r.id === selectedRunId) || runs[0] || null;

  return (
    <div className="space-y-6">
      {/* Goal Composer */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold text-teal-800">
            Autonomous Multi-Step Career Agent
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-[#0B192C]">
            AXIS Coach Agent
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Give the Coach Agent a goal in plain English. It inspects your saved
            profile, verified SkillProof records, and progress, autonomously
            plans and executes real AXIS actions (Career Discovery, Reality
            Check, SkillProof tests, Roadmaps, or Mock Interviews), and saves
            everything to your workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="agent-goal"
              className="block text-xs font-semibold text-slate-600"
            >
              What should the Coach Agent do for you?
            </label>
            <textarea
              id="agent-goal"
              rows={3}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              disabled={running}
              placeholder="e.g. Set my target role to Data Analyst, check my skill gaps, and build a 30-day roadmap for my daily study time."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">Quick missions:</span>
              {quickMissions.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  disabled={running || !aiConfigured}
                  onClick={() => {
                    setGoal(m.prompt);
                    executeGoal(m.prompt);
                  }}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={running || !aiConfigured}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4" />
              {running ? 'Planning & Executing Steps...' : 'Run Coach Agent'}
            </button>
          </div>
        </form>

        {running && (
          <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50/50 px-4 py-3 text-xs text-teal-900">
            Inspecting your saved records, selecting AXIS tools, and saving
            results to your workspace. This may take a few seconds...
          </div>
        )}

        {runs.length > 1 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs">
            <span className="text-slate-500">Saved agent runs:</span>
            {runs.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRunId(r.id)}
                className={`max-w-[260px] truncate rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeRun?.id === r.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {r.goal}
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
      ) : !activeRun ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Bot className="mx-auto h-8 w-8 text-teal-700" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            No autonomous runs yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Pick a quick mission above or write your own preparation goal. The
            agent will inspect your profile and run real AXIS tools for you.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Coaching Brief */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-500">
                  Agent Mission ·{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(activeRun.createdAt).toLocaleString()}
                  </span>
                </p>
                <h2 className="mt-1 font-display text-lg font-bold text-[#0B192C]">
                  {activeRun.goal}
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
                {activeRun.steps.length} tool action
                {activeRun.steps.length === 1 ? '' : 's'} executed
              </span>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Agent Reasoning (Grounded in Saved State)
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">
                  {activeRun.reasoning}
                </p>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-500">
                  Coaching Summary
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#0B192C]">
                  {activeRun.finalSummary}
                </p>
              </div>
            </div>
          </section>

          {/* Autonomous Execution Trace */}
          {activeRun.steps.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <h3 className="font-display text-base font-bold text-[#0B192C]">
                  Autonomous Action Trace
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Every completed step below created or updated real records in
                  your workspace.
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {activeRun.steps.map((step) => (
                  <div
                    key={`${activeRun.id}-step-${step.stepNumber}`}
                    className="flex flex-wrap items-start justify-between gap-4 px-6 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-500 tabular-nums">
                          Step 0{step.stepNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        {step.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Completed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                            <XCircle className="h-3.5 w-3.5" />
                            Failed
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm font-semibold text-[#0B192C]">
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {step.rationale}
                      </p>
                      <p className="mt-1.5 text-xs font-medium text-slate-800">
                        Outcome: {step.outcomeSummary}
                      </p>
                    </div>

                    {step.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => onNavigate(step.targetView)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        {step.actionLabel}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recommended Next Actions */}
          {activeRun.recommendedNextActions.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-[#0B192C]">
                Recommended Next Actions
              </h3>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                {activeRun.recommendedNextActions.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>
          )}

          <AiGuidanceNote note={activeRun.responsibleAiNote} />
        </div>
      )}
    </div>
  );
}
