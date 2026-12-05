import {
  FileText,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { ResumeRecord } from '../types/axis';
import {
  AiGuidanceNote,
  InlineErrorAlert,
  LoadingSkeleton,
} from './CommonUI';

interface ResumeStudioViewProps {
  groqConfigured: boolean;
  onResumeChanged: () => void;
  onNotify: (msg: string) => void;
}

export function ResumeStudioView({
  groqConfigured,
  onResumeChanged,
  onNotify,
}: ResumeStudioViewProps) {
  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getResume()
      .then((res) => {
        if (active) setResume(res.resume);
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof ApiError
              ? err.message
              : 'Could not load saved resume data.'
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleFileSelected(file: File | null) {
    if (!file) return;
    setError(null);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setError('Please upload a PDF (.pdf) or Word (.docx) file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume file must be under 5 MB.');
      return;
    }

    setUploading(true);
    try {
      const res = await api.uploadResume(file);
      setResume(res.resume);
      onResumeChanged();
      onNotify('Resume text extracted and analyzed.');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to process resume file.'
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleDelete() {
    setError(null);
    setDeleting(true);
    try {
      await api.deleteResume();
      setResume(null);
      onResumeChanged();
      onNotify('Resume removed from your account.');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not delete resume.'
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-teal-800">
              100% Optional Module
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#0B192C]">
              Resume Upload &amp; AI Review
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Don&rsquo;t have a resume yet? You can skip this page completely
              and use every feature of AXIS. If you do have a PDF or DOCX
              resume, upload it below for real text extraction and honest
              improvement tips.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading || !groqConfigured}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              {uploading
                ? 'Extracting & Analyzing...'
                : resume
                ? 'Replace Resume (PDF/DOCX)'
                : 'Upload Resume (PDF/DOCX)'}
            </button>

            {resume && (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-700" />
                {deleting ? 'Removing...' : 'Remove'}
              </button>
            )}
          </div>
        </div>

        {!groqConfigured && (
          <p className="mt-3 text-xs font-medium text-amber-800">
            Configure <code className="font-mono">GROQ_API_KEY</code> to analyze
            uploaded resumes.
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
      ) : !resume ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#0B192C]">
            No resume uploaded
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Supports text-based PDF and DOCX files up to 5 MB. Extracted skills
            are labeled strictly as <strong>Resume-Mentioned</strong> in your
            Career Reality Check.
          </p>
        </section>
      ) : (
        <div className="space-y-6">
          {/* Overview */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs text-slate-500">
                  Uploaded File ·{' '}
                  <span className="font-mono tabular-nums">
                    {(resume.fileSize / 1024).toFixed(1)} KB
                  </span>{' '}
                  ·{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(resume.uploadedAt).toLocaleDateString()}
                  </span>
                </p>
                <h2 className="mt-1 font-display text-lg font-bold text-[#0B192C]">
                  {resume.fileName}
                </h2>
              </div>
              <span className="text-xs font-semibold text-teal-800">
                Provenance Tag: Resume-Mentioned
              </span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-700">
              {resume.analysis.summary}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Resume-Mentioned Skills ({resume.analysis.extractedSkills.length})
                </h3>
                {resume.analysis.extractedSkills.length > 0 ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-800">
                    {resume.analysis.extractedSkills.join(' · ')}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No explicit skills section detected.
                  </p>
                )}
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  Education Detected
                </h3>
                {resume.analysis.education.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-sm text-slate-700">
                    {resume.analysis.education.map((ed) => (
                      <li key={ed}>• {ed}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No education entries extracted.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Projects & Internships */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-[#0B192C]">
                Projects Extracted
              </h3>
              {resume.analysis.projects.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100">
                  {resume.analysis.projects.map((proj) => (
                    <div key={proj.name} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold text-[#0B192C]">
                        {proj.name}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {proj.description}
                      </p>
                      {proj.technologies.length > 0 && (
                        <p className="mt-1 font-mono text-xs text-teal-800">
                          {proj.technologies.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  No projects were detected in the uploaded resume.
                </p>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-[#0B192C]">
                Internships &amp; Experience Extracted
              </h3>
              {resume.analysis.internships.length > 0 ? (
                <div className="mt-4 divide-y divide-slate-100">
                  {resume.analysis.internships.map((item) => (
                    <div
                      key={`${item.role}-${item.organization}`}
                      className="py-3 first:pt-0 last:pb-0"
                    >
                      <p className="text-sm font-semibold text-[#0B192C]">
                        {item.role}{' '}
                        <span className="font-normal text-slate-500">
                          · {item.organization}
                        </span>
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {item.highlights}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">
                  No internships detected (common for beginners — highlight
                  coursework and personal projects instead).
                </p>
              )}
            </section>
          </div>

          {/* Strengths & Concrete Improvements */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-xs font-semibold text-emerald-800">
                Resume Strengths
              </h3>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                {resume.analysis.strengths.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-xs font-semibold text-amber-800">
                Actionable Improvement Suggestions
              </h3>
              <ul className="mt-3 space-y-2 text-sm leading-relaxed text-slate-700">
                {resume.analysis.improvements.map((imp) => (
                  <li key={imp}>• {imp}</li>
                ))}
              </ul>
            </section>
          </div>

          <details className="rounded-xl border border-slate-200 bg-white p-5">
            <summary className="cursor-pointer text-xs font-semibold text-slate-600">
              View Raw Extracted Text Excerpt
            </summary>
            <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-700">
              {resume.extractedTextPreview}
            </pre>
          </details>

          <AiGuidanceNote note={resume.analysis.responsibleAiNote} />
        </div>
      )}
    </div>
  );
}
