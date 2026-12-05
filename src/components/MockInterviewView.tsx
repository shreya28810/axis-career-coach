import { CheckCircle2, MessageSquare, Play, Send } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type {
  AuthUser,
  InterviewType,
  MockInterviewRecord,
} from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';

const INTERVIEW_TYPES: Array<{ id: InterviewType; label: string }> = [
  { id: 'hr', label: 'HR' },
  { id: 'technical', label: 'Technical' },
  { id: 'behavioral', label: 'Behavioral' },
  { id: 'scenario', label: 'Scenario' },
];

interface MockInterviewViewProps {
  user: AuthUser;
  groqConfigured: boolean;
  onInterviewUpdated: () => void;
  onNotify: (msg: string) => void;
}

export function MockInterviewView({
  user,
  groqConfigured,
  onInterviewUpdated,
  onNotify,
}: MockInterviewViewProps) {
  const [roleTitle, setRoleTitle] = useState(
    user.selectedRole || 'Software Developer'
  );
  const [interviewType, setInterviewType] =
    useState<InterviewType>('technical');
  const [sessions, setSessions] = useState<MockInterviewRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user.selectedRole) setRoleTitle(user.selectedRole);
  }, [user.selectedRole]);

  useEffect(() => {
    let active = true;
    api
      .getInterviews()
      .then((res) => {
        if (!active) return;
        setSessions(res.interviews);
        if (res.interviews[0]) {
          setActiveId(res.interviews[0].id);
          const firstUnanswered =
            res.interviews[0].questions.find((q) => !q.studentAnswer) ||
            res.interviews[0].questions[0];
          if (firstUnanswered) setActiveQuestionId(firstUnanswered.questionId);
        }
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load mock interview sessions.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeSession =
    sessions.find((s) => s.id === activeId) || sessions[0] || null;
  const activeQuestion =
    activeSession?.questions.find((q) => q.questionId === activeQuestionId) ||
    activeSession?.questions[0] ||
    null;

  useEffect(() => {
    if (activeQuestion) {
      setAnswerText(activeQuestion.studentAnswer || '');
    }
  }, [activeQuestion?.questionId, activeSession?.id]);

  async function handleStartSession(e: React.FormEvent) {
    e.preventDefault();
    if (roleTitle.trim().length < 2) {
      setError('Enter a target role to start a mock interview.');
      return;
    }

    setError(null);
    setStarting(true);
    try {
      const res = await api.startInterview({
        roleTitle: roleTitle.trim(),
        interviewType,
      });
      setSessions((prev) => [res.interview, ...prev]);
      setActiveId(res.interview.id);
      if (res.interview.questions[0]) {
        setActiveQuestionId(res.interview.questions[0].questionId);
        setAnswerText('');
      }
      onInterviewUpdated();
      onNotify(
        `${interviewType.toUpperCase()} mock interview ready for ${roleTitle.trim()}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to start mock interview.'
      );
    } finally {
      setStarting(false);
    }
  }

  async function handleSubmitAnswer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSession || !activeQuestion) return;
    if (answerText.trim().length < 10) {
      setError('Write at least 10 characters so AXIS can evaluate your answer.');
      return;
    }

    setError(null);
    setEvaluating(true);
    try {
      const res = await api.submitInterviewAnswer(activeSession.id, {
        questionId: activeQuestion.questionId,
        answer: answerText.trim(),
      });
      setSessions((prev) =>
        prev.map((s) => (s.id === res.interview.id ? res.interview : s))
      );
      onInterviewUpdated();
      onNotify('Interview response evaluated and saved.');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to evaluate your answer.'
      );
    } finally {
      setEvaluating(false);
    }
  }

  function ratingTone(rating: string) {
    if (rating === 'Strong') return 'text-emerald-700';
    if (rating === 'Solid') return 'text-teal-700';
    if (rating === 'Developing') return 'text-amber-700';
    return 'text-red-700';
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl font-bold text-[#0B192C]">
            AI Mock Interview Studio
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Practice HR, technical, behavioral, and workplace scenario questions
            tailored to your chosen role. Submit written answers for structured
            feedback on correctness, relevance, clarity, and communication.
          </p>
        </div>

        <form
          onSubmit={handleStartSession}
          className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end"
        >
          <div className="md:col-span-5">
            <label
              htmlFor="iv-role"
              className="block text-xs font-semibold text-slate-600"
            >
              Interview Role
            </label>
            <input
              id="iv-role"
              type="text"
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder="e.g. Software Engineer, Business Analyst"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <span className="block text-xs font-semibold text-slate-600">
              Interview Mode
            </span>
            <div className="mt-1.5 grid grid-cols-4 rounded-lg bg-slate-100 p-1">
              {INTERVIEW_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInterviewType(t.id)}
                  className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    interviewType === t.id
                      ? 'bg-white text-[#0B192C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={starting || !groqConfigured}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              {starting ? 'Preparing Questions...' : 'Start New Session'}
            </button>
          </div>
        </form>

        {sessions.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs">
            <span className="text-slate-500">Past sessions:</span>
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveId(s.id);
                  if (s.questions[0]) {
                    setActiveQuestionId(s.questions[0].questionId);
                  }
                }}
                className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors ${
                  activeSession?.id === s.id
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {s.roleTitle} · {s.interviewType}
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
      ) : !activeSession || !activeQuestion ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <MessageSquare className="mx-auto h-8 w-8 text-teal-700" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            No mock interview sessions yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Select a role and interview mode above to generate realistic
            interview questions and practice your written responses.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Question List */}
          <aside className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
            <div className="border-b border-slate-100 px-2 pb-3">
              <p className="text-xs capitalize text-slate-500">
                {activeSession.interviewType} Interview
              </p>
              <h2 className="font-display text-base font-bold text-[#0B192C]">
                {activeSession.roleTitle}
              </h2>
            </div>

            <div className="mt-3 space-y-1.5">
              {activeSession.questions.map((q, idx) => {
                const selected = q.questionId === activeQuestion.questionId;
                const answered = Boolean(q.studentAnswer);
                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => {
                      setActiveQuestionId(q.questionId);
                      setError(null);
                    }}
                    className={`w-full rounded-lg border px-3.5 py-3 text-left transition-colors ${
                      selected
                        ? 'border-teal-600 bg-teal-50/60'
                        : 'border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#0B192C] tabular-nums">
                        Q0{idx + 1}
                      </span>
                      {answered ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Reviewed
                        </span>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-700">
                      {q.prompt}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Active Question + Feedback */}
          <div className="space-y-5 lg:col-span-8">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <p className="text-xs text-slate-500">
                {activeQuestion.category} · Focus: {activeQuestion.focusArea}
              </p>
              <h3 className="mt-2 font-display text-lg font-bold leading-snug text-[#0B192C]">
                {activeQuestion.prompt}
              </h3>

              <form onSubmit={handleSubmitAnswer} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="iv-answer"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Your Answer
                  </label>
                  <textarea
                    id="iv-answer"
                    rows={6}
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Type your response clearly as you would speak it in an interview..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {answerText.trim().length} characters
                  </span>
                  <button
                    type="submit"
                    disabled={evaluating || !groqConfigured}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0B192C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#132540] disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {evaluating
                      ? 'Evaluating Response...'
                      : activeQuestion.feedback
                      ? 'Re-submit & Evaluate'
                      : 'Submit for AI Feedback'}
                  </button>
                </div>
              </form>
            </section>

            {activeQuestion.feedback && (
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h4 className="font-display text-base font-bold text-[#0B192C]">
                  Structured Interview Feedback
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {activeQuestion.feedback.overallSummary}
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 border-y border-slate-100 py-5 sm:grid-cols-2">
                  {(
                    [
                      ['Correctness', activeQuestion.feedback.correctness],
                      ['Relevance', activeQuestion.feedback.relevance],
                      ['Clarity', activeQuestion.feedback.clarity],
                      ['Communication', activeQuestion.feedback.communication],
                    ] as const
                  ).map(([label, metric]) => (
                    <div key={label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-600">
                          {label}
                        </span>
                        <span
                          className={`font-semibold ${ratingTone(
                            metric.rating
                          )}`}
                        >
                          {metric.rating}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600">
                        {metric.comment}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <h5 className="text-xs font-semibold text-emerald-800">
                      Strengths
                    </h5>
                    <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-700">
                      {activeQuestion.feedback.strengths.map((s) => (
                        <li key={s}>• {s}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <h5 className="text-xs font-semibold text-amber-800">
                      How to Strengthen
                    </h5>
                    <ul className="mt-2 space-y-1 text-xs leading-relaxed text-slate-700">
                      {activeQuestion.feedback.improvements.map((imp) => (
                        <li key={imp}>• {imp}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <h5 className="text-xs font-semibold text-slate-600">
                    Suggested Approach
                  </h5>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    {activeQuestion.feedback.suggestedApproach}
                  </p>
                </div>
              </section>
            )}

            <AiGuidanceNote note={activeSession.responsibleAiNote} />
          </div>
        </div>
      )}
    </div>
  );
}
