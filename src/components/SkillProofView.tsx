import {
  CheckCircle2,
  ClipboardCheck,
  Play,
  Send,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { AssessmentRecord, AuthUser } from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';

interface SkillProofViewProps {
  user: AuthUser;
  groqConfigured: boolean;
  onAssessmentCompleted: () => void;
  onNotify: (msg: string) => void;
}

export function SkillProofView({
  user,
  groqConfigured,
  onAssessmentCompleted,
  onNotify,
}: SkillProofViewProps) {
  const [roleTitle, setRoleTitle] = useState(
    user.selectedRole || 'Software Developer'
  );
  const [difficulty, setDifficulty] = useState<
    'foundational' | 'intermediate' | 'placement_ready'
  >(user.category === 'beginner' ? 'foundational' : 'intermediate');
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mcqDrafts, setMcqDrafts] = useState<Record<string, number>>({});
  const [textDrafts, setTextDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user.selectedRole) setRoleTitle(user.selectedRole);
  }, [user.selectedRole]);

  useEffect(() => {
    let active = true;
    api
      .getAssessments()
      .then((res) => {
        if (!active) return;
        setAssessments(res.assessments);
        if (res.assessments[0]) {
          setActiveId(res.assessments[0].id);
        }
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load SkillProof history.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeAssessment =
    assessments.find((a) => a.id === activeId) || assessments[0] || null;

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (roleTitle.trim().length < 2) {
      setError('Enter a target role to generate a SkillProof test.');
      return;
    }

    setError(null);
    setGenerating(true);
    try {
      const res = await api.generateAssessment({
        roleTitle: roleTitle.trim(),
        difficulty,
      });
      setAssessments((prev) => [res.assessment, ...prev]);
      setActiveId(res.assessment.id);
      setMcqDrafts({});
      setTextDrafts({});
      onNotify(`SkillProof assessment created for ${roleTitle.trim()}.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to generate SkillProof assessment.'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleSubmit() {
    if (!activeAssessment) return;

    const answers = activeAssessment.questions.map((q) => ({
      questionId: q.id,
      selectedOptionIndex:
        q.format === 'mcq' ? mcqDrafts[q.id] : undefined,
      textAnswer:
        q.format === 'short_answer' ? textDrafts[q.id] || '' : undefined,
    }));

    const unansweredMcqs = activeAssessment.questions.filter(
      (q) => q.format === 'mcq' && mcqDrafts[q.id] === undefined
    ).length;

    if (unansweredMcqs > 0) {
      setError(
        `Please select an option for all ${unansweredMcqs} remaining multiple-choice question(s) before submitting.`
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await api.submitAssessment(activeAssessment.id, answers);
      setAssessments((prev) =>
        prev.map((a) => (a.id === res.assessment.id ? res.assessment : a))
      );
      onAssessmentCompleted();
      onNotify(
        `Assessment graded: ${res.assessment.scorePercent}% recorded to your SkillProof history.`
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to evaluate assessment.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-bold text-[#0B192C]">
            SkillProof Assessments
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Verify abilities through mixed 8-question role evaluations covering
            aptitude, logical reasoning, technical MCQs, and scenario-based
            responses. Passed skills automatically count as{' '}
            <strong className="font-semibold text-slate-800">
              Assessment-Demonstrated
            </strong>{' '}
            in your Career Reality Check.
          </p>
        </div>

        <form
          onSubmit={handleGenerate}
          className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-6">
            <label
              htmlFor="sp-role"
              className="block text-xs font-semibold text-slate-600"
            >
              Assessment Role
            </label>
            <input
              id="sp-role"
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="e.g. Data Analyst, Frontend Engineer, Business Analyst"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="sp-diff"
              className="block text-xs font-semibold text-slate-600"
            >
              Difficulty Level
            </label>
            <select
              id="sp-diff"
              value={difficulty}
              onChange={(e) =>
                setDifficulty(
                  e.target.value as
                    | 'foundational'
                    | 'intermediate'
                    | 'placement_ready'
                )
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="foundational">Foundational (Beginner)</option>
              <option value="intermediate">Intermediate</option>
              <option value="placement_ready">Placement Ready</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={generating || !groqConfigured}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              {generating ? 'Generating Test...' : 'New Assessment'}
            </button>
          </div>
        </form>

        {assessments.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs">
            <span className="text-slate-500">Assessment history:</span>
            {assessments.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveId(item.id);
                  setError(null);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  activeAssessment?.id === item.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.roleTitle}
                {item.scorePercent !== null ? ` · ${item.scorePercent}%` : ' · In Progress'}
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
      ) : !activeAssessment ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ClipboardCheck className="mx-auto h-8 w-8 text-teal-700" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            Ready to test your skills?
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Generate your first SkillProof test above to benchmark aptitude,
            logic, technical fundamentals, and workplace scenarios.
          </p>
        </section>
      ) : activeAssessment.status === 'in_progress' ? (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-6 py-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B192C]">
                {activeAssessment.roleTitle} Assessment
              </h2>
              <p className="text-xs capitalize text-slate-500">
                {activeAssessment.difficulty.replace('_', ' ')} ·{' '}
                <span className="font-mono tabular-nums">
                  {activeAssessment.questions.length}
                </span>{' '}
                questions (6 MCQs + 2 Scenarios)
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-teal-800 tabular-nums">
              In Progress
            </span>
          </div>

          {activeAssessment.questions.map((q, index) => (
            <article
              key={q.id}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-[#0B192C] tabular-nums">
                  Question 0{index + 1}
                </span>
                <span className="capitalize">
                  {q.type} · Skill: {q.skillTested}
                </span>
              </div>

              <p className="mt-3 text-base font-medium leading-relaxed text-[#0B192C]">
                {q.prompt}
              </p>

              {q.format === 'mcq' ? (
                <div className="mt-4 space-y-2.5">
                  {q.options.map((opt, optIdx) => {
                    const checked = mcqDrafts[q.id] === optIdx;
                    return (
                      <label
                        key={`${q.id}-${optIdx}`}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors ${
                          checked
                            ? 'border-teal-600 bg-teal-50/60 text-[#0B192C]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={checked}
                          onChange={() =>
                            setMcqDrafts((prev) => ({
                              ...prev,
                              [q.id]: optIdx,
                            }))
                          }
                          className="mt-0.5 accent-teal-600"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-4">
                  <label
                    htmlFor={`text-${q.id}`}
                    className="block text-xs font-medium text-slate-500"
                  >
                    Write a clear, structured response (evaluated by AI against
                    the role rubric)
                  </label>
                  <textarea
                    id={`text-${q.id}`}
                    rows={4}
                    value={textDrafts[q.id] || ''}
                    onChange={(e) =>
                      setTextDrafts((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder="Explain your step-by-step reasoning and practical approach..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              )}
            </article>
          ))}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B192C] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#132540] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {submitting
                ? 'Evaluating Answers...'
                : 'Submit Assessment for Grading'}
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-6">
          {/* Score Overview */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <p className="text-xs text-slate-500">
                  Completed SkillProof Report ·{' '}
                  <span className="font-mono tabular-nums">
                    {activeAssessment.completedAt
                      ? new Date(
                          activeAssessment.completedAt
                        ).toLocaleDateString()
                      : ''}
                  </span>
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#0B192C]">
                  {activeAssessment.roleTitle}
                </h2>
              </div>

              <div className="text-right">
                <p className="text-xs text-slate-500">Overall Score</p>
                <p className="font-mono text-3xl font-bold text-teal-700 tabular-nums">
                  {activeAssessment.scorePercent ?? 0}%
                </p>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {activeAssessment.earnedPoints ?? 0} /{' '}
                  {activeAssessment.maxPoints ?? 0} pts
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div>
                <h3 className="text-xs font-semibold text-emerald-800">
                  Assessment-Demonstrated Skills
                </h3>
                {activeAssessment.demonstratedSkills.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-sm text-slate-800">
                    {activeAssessment.demonstratedSkills.map((s) => (
                      <li key={s}>• {s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No skills passed threshold yet — review explanations below.
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-amber-800">
                  Needs Reinforcement
                </h3>
                {activeAssessment.weakSkills.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-sm text-slate-800">
                    {activeAssessment.weakSkills.map((s) => (
                      <li key={s}>• {s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No weak areas flagged on this test.
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-600">
                  Priority Improvement Areas
                </h3>
                <ul className="mt-2 space-y-1 text-sm text-slate-700">
                  {activeAssessment.improvementAreas.map((area) => (
                    <li key={area}>• {area}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Per-Question Breakdown */}
          <div className="space-y-4">
            {activeAssessment.questions.map((q, idx) => {
              const ev = activeAssessment.evaluations.find(
                (e) => e.questionId === q.id
              );
              const ans = activeAssessment.answers.find(
                (a) => a.questionId === q.id
              );

              return (
                <article
                  key={q.id}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      {ev?.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-700" />
                      )}
                      <span
                        className={
                          ev?.isCorrect ? 'text-emerald-800' : 'text-red-800'
                        }
                      >
                        Q0{idx + 1} · {ev?.isCorrect ? 'Passed' : 'Needs Review'}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="capitalize text-slate-600">
                        {q.type} ({q.skillTested})
                      </span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                      {ev?.score ?? 0} / {ev?.maxScore ?? 10}
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm font-semibold text-[#0B192C]">
                    {q.prompt}
                  </p>

                  <p className="mt-2 text-xs text-slate-600">
                    <strong className="font-semibold text-slate-800">
                      Your answer:{' '}
                    </strong>
                    {q.format === 'mcq'
                      ? ans?.selectedOptionIndex !== undefined
                        ? q.options[ans.selectedOptionIndex] || 'Selected option'
                        : 'Not answered'
                      : ans?.textAnswer || 'No written answer submitted'}
                  </p>

                  {ev && (
                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed">
                      <p className="text-slate-800">
                        <strong className="font-semibold">Feedback: </strong>
                        {ev.feedback}
                      </p>
                      {ev.mistakeExplanation && (
                        <p className="text-red-800">
                          <strong className="font-semibold">
                            What to fix:{' '}
                          </strong>
                          {ev.mistakeExplanation}
                        </p>
                      )}
                      <p className="text-slate-600">
                        <strong className="font-semibold text-slate-800">
                          Correct reasoning:{' '}
                        </strong>
                        {ev.correctReference}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <AiGuidanceNote note={activeAssessment.responsibleAiNote} />
        </section>
      )}
    </div>
  );
}
