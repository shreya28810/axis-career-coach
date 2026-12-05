import { BookOpen, CheckSquare, Clock, RefreshCw, Square } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { AuthUser, RoadmapRecord } from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';

interface RoadmapViewProps {
  user: AuthUser;
  groqConfigured: boolean;
  onRoadmapUpdated: () => void;
  onNotify: (msg: string) => void;
}

export function RoadmapView({
  user,
  groqConfigured,
  onRoadmapUpdated,
  onNotify,
}: RoadmapViewProps) {
  const [roleTitle, setRoleTitle] = useState(
    user.selectedRole || 'Software Developer'
  );
  const [durationDays, setDurationDays] = useState<7 | 30 | 60>(30);
  const [dailyPrepMinutes, setDailyPrepMinutes] = useState(
    user.profile.dailyPrepMinutes || 60
  );
  const [roadmaps, setRoadmaps] = useState<RoadmapRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user.selectedRole) setRoleTitle(user.selectedRole);
  }, [user.selectedRole]);

  useEffect(() => {
    let active = true;
    api
      .getRoadmaps()
      .then((res) => {
        if (!active) return;
        setRoadmaps(res.roadmaps);
        if (res.roadmaps[0]) setActiveId(res.roadmaps[0].id);
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load saved learning roadmaps.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeRoadmap =
    roadmaps.find((r) => r.id === activeId) || roadmaps[0] || null;

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (roleTitle.trim().length < 2) {
      setError('Enter a target role before generating a roadmap.');
      return;
    }

    setError(null);
    setGenerating(true);
    try {
      const res = await api.generateRoadmap({
        roleTitle: roleTitle.trim(),
        durationDays,
        dailyPrepMinutes,
      });
      setRoadmaps((prev) => [res.roadmap, ...prev]);
      setActiveId(res.roadmap.id);
      onRoadmapUpdated();
      onNotify(
        `${durationDays}-day learning roadmap created for ${roleTitle.trim()}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to generate learning roadmap.'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleTask(taskId: string, nextCompleted: boolean) {
    if (!activeRoadmap) return;
    setTogglingTaskId(taskId);
    setError(null);
    try {
      const res = await api.toggleRoadmapTask(
        activeRoadmap.id,
        taskId,
        nextCompleted
      );
      setRoadmaps((prev) =>
        prev.map((r) => (r.id === res.roadmap.id ? res.roadmap : r))
      );
      onRoadmapUpdated();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not update task progress.'
      );
    } finally {
      setTogglingTaskId(null);
    }
  }

  const allTasks = activeRoadmap
    ? activeRoadmap.phases.flatMap((p) => p.tasks)
    : [];
  const completedCount = allTasks.filter((t) => t.completed).length;
  const completionPercent =
    allTasks.length > 0
      ? Math.round((completedCount / allTasks.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-bold text-[#0B192C]">
            Personalized Learning Roadmap
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Generate practical 7-day, 30-day, or 60-day study plans aligned to
            your identified skill gaps and daily preparation time, with free
            learning resources and persistent task tracking.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end"
        >
          <div className="md:col-span-5">
            <label
              htmlFor="rm-role"
              className="block text-xs font-semibold text-slate-600"
            >
              Target Role
            </label>
            <input
              id="rm-role"
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="e.g. Full-Stack Developer, Data Analyst"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <span className="block text-xs font-semibold text-slate-600">
              Plan Horizon
            </span>
            <div className="mt-1.5 grid grid-cols-3 rounded-lg bg-slate-100 p-1">
              {([7, 30, 60] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setDurationDays(days)}
                  className={`rounded-md py-1.5 font-mono text-xs font-semibold tabular-nums transition-colors ${
                    durationDays === days
                      ? 'bg-white text-[#0B192C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="rm-mins"
              className="block text-xs font-semibold text-slate-600"
            >
              Daily Time (min)
            </label>
            <input
              id="rm-mins"
              type="number"
              min={15}
              max={360}
              step={15}
              value={dailyPrepMinutes}
              onChange={(e) => setDailyPrepMinutes(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={generating || !groqConfigured}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`}
              />
              {generating ? 'Building...' : 'Build Plan'}
            </button>
          </div>
        </form>

        {roadmaps.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs">
            <span className="text-slate-500">Saved roadmaps:</span>
            {roadmaps.map((rm) => (
              <button
                key={rm.id}
                type="button"
                onClick={() => setActiveId(rm.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeRoadmap?.id === rm.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {rm.roleTitle} · {rm.durationDays} Days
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
      ) : !activeRoadmap ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-teal-700" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            No learning roadmap yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Choose a 7-day sprint, 30-day foundation, or 60-day placement track
            above to create an actionable study schedule.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Progress Header */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-xs text-slate-500">
                  <span className="font-mono tabular-nums">
                    {activeRoadmap.durationDays}-Day Plan
                  </span>{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeRoadmap.dailyPrepMinutes} min/day
                  </span>
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#0B192C]">
                  {activeRoadmap.roleTitle} Study Roadmap
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {activeRoadmap.summary}
                </p>
                {activeRoadmap.targetSkillGaps.length > 0 && (
                  <p className="mt-2 text-xs text-slate-600">
                    <strong className="font-semibold text-slate-800">
                      Priority gaps addressed:{' '}
                    </strong>
                    {activeRoadmap.targetSkillGaps.join(' · ')}
                  </p>
                )}
              </div>

              <div className="min-w-[160px] text-right">
                <p className="text-xs text-slate-500">Completion Progress</p>
                <p className="mt-0.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                  {completionPercent}%
                </p>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {completedCount} of {allTasks.length} tasks done
                </p>
              </div>
            </div>

            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-teal-600 transition-all duration-200"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
          </section>

          {/* Phases */}
          <div className="space-y-5">
            {activeRoadmap.phases.map((phase) => (
              <section
                key={`${phase.phaseNumber}-${phase.title}`}
                className="rounded-xl border border-slate-200 bg-white"
              >
                <div className="border-b border-slate-200 px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-[#0B192C]">
                      <span className="font-mono text-sm text-teal-700 tabular-nums">
                        0{phase.phaseNumber}.
                      </span>{' '}
                      {phase.title}
                    </h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {phase.dayRange} · {phase.focusArea}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {phase.tasks.map((task) => {
                    const busy = togglingTaskId === task.taskId;
                    return (
                      <div
                        key={task.taskId}
                        className="flex items-start gap-4 px-6 py-4 transition-colors hover:bg-slate-50/60"
                      >
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleToggleTask(task.taskId, !task.completed)
                          }
                          aria-label={
                            task.completed
                              ? `Mark ${task.title} incomplete`
                              : `Mark ${task.title} complete`
                          }
                          className="mt-0.5 shrink-0 text-teal-700 disabled:opacity-50"
                        >
                          {task.completed ? (
                            <CheckSquare className="h-5 w-5 text-teal-600" />
                          ) : (
                            <Square className="h-5 w-5 text-slate-400 hover:text-teal-600" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p
                              className={`text-sm font-semibold ${
                                task.completed
                                  ? 'text-slate-400 line-through'
                                  : 'text-[#0B192C]'
                              }`}
                            >
                              <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                                {task.dayLabel}
                              </span>{' '}
                              — {task.title}
                            </p>
                            <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 tabular-nums">
                              <Clock className="h-3.5 w-3.5" />
                              {task.estimatedMinutes} min
                            </span>
                          </div>

                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            <strong className="font-semibold text-slate-700">
                              Objective:{' '}
                            </strong>
                            {task.objective}
                          </p>

                          {task.freeResources.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                              {task.freeResources.map((res) => (
                                <span key={`${task.taskId}-${res.title}`}>
                                  <strong className="font-medium text-teal-800">
                                    {res.provider}:
                                  </strong>{' '}
                                  {res.title}{' '}
                                  <span className="text-slate-400">
                                    ({res.resourceType})
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <AiGuidanceNote note={activeRoadmap.responsibleAiNote} />
        </div>
      )}
    </div>
  );
}
