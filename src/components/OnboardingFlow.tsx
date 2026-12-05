import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react';
import React, { useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { AuthUser, StudentCategory } from '../types/axis';
import { AxisLogo } from './AxisLogo';
import { InlineErrorAlert } from './CommonUI';

const SUGGESTED_SKILLS = [
  'Python',
  'Java',
  'JavaScript',
  'SQL',
  'Excel',
  'Data Structures',
  'HTML/CSS',
  'Communication',
  'Problem Solving',
  'Git',
  'UI/UX Fundamentals',
  'Business Analysis',
];

const SUGGESTED_INTERESTS = [
  'Software Development',
  'Data & Analytics',
  'Product Management',
  'UI/UX Design',
  'Cybersecurity',
  'Business & Consulting',
  'Marketing & Growth',
  'Cloud & DevOps',
  'AI & Machine Learning',
  'Operations & Finance',
];

interface OnboardingFlowProps {
  user: AuthUser;
  mode?: 'onboarding' | 'edit';
  onSaved: (user: AuthUser, openResumeAfter?: boolean) => void;
}

export function OnboardingFlow({
  user,
  mode = 'onboarding',
  onSaved,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState<StudentCategory>(user.category);
  const [fullName, setFullName] = useState(user.profile.fullName || '');
  const [degree, setDegree] = useState(user.profile.degree || '');
  const [branch, setBranch] = useState(user.profile.branch || '');
  const [college, setCollege] = useState(user.profile.college || '');
  const [academicYear, setAcademicYear] = useState(
    user.profile.academicYear || '2nd Year'
  );
  const [graduationYear, setGraduationYear] = useState(
    user.profile.graduationYear || '2027'
  );
  const [skills, setSkills] = useState<string[]>(user.profile.skills || []);
  const [skillInput, setSkillInput] = useState('');
  const [interests, setInterests] = useState<string[]>(
    user.profile.interests || []
  );
  const [interestInput, setInterestInput] = useState('');
  const [careerGoals, setCareerGoals] = useState(
    user.profile.careerGoals || ''
  );
  const [experience, setExperience] = useState(user.profile.experience || '');
  const [dailyPrepMinutes, setDailyPrepMinutes] = useState(
    user.profile.dailyPrepMinutes || 60
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addTag(
    raw: string,
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void
  ) {
    const cleaned = raw.trim();
    if (!cleaned) return;
    if (
      !current.some((item) => item.toLowerCase() === cleaned.toLowerCase())
    ) {
      setter([...current, cleaned]);
    }
    clearInput();
  }

  function removeTag(
    target: string,
    current: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) {
    setter(current.filter((item) => item !== target));
  }

  function validateStep(currentStep: 1 | 2 | 3): string | null {
    if (currentStep === 1) {
      if (fullName.trim().length < 2) return 'Please enter your full name.';
      if (degree.trim().length < 2)
        return 'Please enter your degree (e.g. B.Tech, BBA, B.Sc).';
      if (branch.trim().length < 2)
        return 'Please enter your branch or specialization.';
      if (college.trim().length < 2) return 'Please enter your college name.';
      if (!/^\d{4}$/.test(graduationYear.trim()))
        return 'Enter a 4-digit expected graduation year (e.g. 2027).';
    }
    if (currentStep === 2) {
      if (interests.length === 0) {
        return 'Add at least one area of interest so career discovery can tailor roles.';
      }
    }
    if (currentStep === 3) {
      if (careerGoals.trim().length < 5) {
        return 'Share a short description of your career goals or what you hope to explore.';
      }
    }
    return null;
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : prev));
  }

  async function handleSave(openResumeAfter = false) {
    const step1Err = validateStep(1);
    const step2Err = validateStep(2);
    const step3Err = validateStep(3);
    const firstErr = step1Err || step2Err || step3Err;
    if (firstErr) {
      setError(firstErr);
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const res = await api.updateProfile({
        category,
        onboardingCompleted: true,
        profile: {
          fullName: fullName.trim(),
          degree: degree.trim(),
          branch: branch.trim(),
          college: college.trim(),
          academicYear,
          graduationYear: graduationYear.trim(),
          skills,
          interests,
          careerGoals: careerGoals.trim(),
          experience: experience.trim(),
          dailyPrepMinutes,
        },
      });
      onSaved(res.user, openResumeAfter);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not save your profile. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  const isStandalone = mode === 'onboarding';

  return (
    <div
      className={
        isStandalone
          ? 'min-h-screen bg-[#F8FAFC] px-4 py-10 sm:px-8'
          : 'space-y-6'
      }
    >
      <div className={isStandalone ? 'mx-auto max-w-3xl' : 'max-w-3xl'}>
        {isStandalone && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <AxisLogo variant="dark" showTagline />
            <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
              Step {step} of 3
            </span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="border-b border-slate-200 pb-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-[#0B192C]">
                  {isStandalone
                    ? 'Set up your student profile'
                    : 'Student Profile & Preparation Preferences'}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  AXIS uses your real academic background, interests, and daily
                  study time to personalize career paths and roadmaps.
                </p>
              </div>
              {!isStandalone && (
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  {([1, 2, 3] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setStep(s);
                      }}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        step === s
                          ? 'bg-white text-[#0B192C] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {s === 1
                        ? '1. Academics'
                        : s === 2
                        ? '2. Skills & Interests'
                        : '3. Goals & Schedule'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isStandalone && (
              <div className="mt-5 grid grid-cols-3 gap-2">
                {[
                  { id: 1 as const, label: 'Academic Profile' },
                  { id: 2 as const, label: 'Skills & Interests' },
                  { id: 3 as const, label: 'Goals & Daily Time' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStep(item.id)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      step === item.id
                        ? 'border-teal-600 bg-teal-50/70 text-[#0B192C]'
                        : step > item.id
                        ? 'border-slate-200 bg-slate-50 text-teal-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    <span className="font-mono tabular-nums">0{item.id}.</span>{' '}
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 space-y-6">
            {error && (
              <InlineErrorAlert
                message={error}
                onDismiss={() => setError(null)}
              />
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <span className="block text-sm font-medium text-slate-800">
                    Student Category
                  </span>
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setCategory('beginner')}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        category === 'beginner'
                          ? 'border-teal-600 bg-teal-50/60'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#0B192C]">
                        Beginner
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Early-year student or starting fresh. Full access to all
                        AXIS modules with beginner-friendly pacing.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategory('placement_aspirant')}
                      className={`rounded-lg border p-3.5 text-left transition-colors ${
                        category === 'placement_aspirant'
                          ? 'border-teal-600 bg-teal-50/60'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#0B192C]">
                        Placement Aspirant
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Preparing for internships or campus placements with
                        role-focused gap checks and mock interviews.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="prof-name"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-college"
                      className="block text-sm font-medium text-slate-800"
                    >
                      College / University
                    </label>
                    <input
                      id="prof-college"
                      type="text"
                      value={college}
                      onChange={(e) => setCollege(e.target.value)}
                      placeholder="e.g. National Institute of Technology"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-degree"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Degree
                    </label>
                    <input
                      id="prof-degree"
                      type="text"
                      value={degree}
                      onChange={(e) => setDegree(e.target.value)}
                      placeholder="e.g. B.Tech, B.Sc, BBA, MCA"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-branch"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Branch / Major
                    </label>
                    <input
                      id="prof-branch"
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="e.g. Computer Science, Mechanical, Commerce"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-year"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Academic Year
                    </label>
                    <select
                      id="prof-year"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="1st Year">1st Year</option>
                      <option value="2nd Year">2nd Year</option>
                      <option value="3rd Year">3rd Year</option>
                      <option value="4th Year / Final Year">
                        4th Year / Final Year
                      </option>
                      <option value="Postgraduate">Postgraduate</option>
                      <option value="Recent Graduate">Recent Graduate</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="prof-grad"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Graduation Year
                    </label>
                    <input
                      id="prof-grad"
                      type="text"
                      value={graduationYear}
                      onChange={(e) => setGraduationYear(e.target.value)}
                      placeholder="e.g. 2027"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <label
                    htmlFor="skill-add"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Self-Reported Current Skills (optional if just starting)
                  </label>
                  <p className="mt-0.5 text-xs text-slate-500">
                    These are tagged as Self-Reported until you verify them in
                    SkillProof.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="skill-add"
                      type="text"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(skillInput, skills, setSkills, () =>
                            setSkillInput('')
                          );
                        }
                      }}
                      placeholder="Type a skill and press Enter (e.g. Python, SQL, Public Speaking)"
                      className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTag(skillInput, skills, setSkills, () =>
                          setSkillInput('')
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>

                  {skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {skills.map((skill) => (
                        <button
                          key={skill}
                          type="button"
                          onClick={() => removeTag(skill, skills, setSkills)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100"
                        >
                          {skill}
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-3">
                    <p className="text-xs text-slate-500">Quick add:</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {SUGGESTED_SKILLS.filter((s) => !skills.includes(s)).map(
                        (s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSkills([...skills, s])}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                          >
                            + {s}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-5">
                  <label
                    htmlFor="interest-add"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Areas of Interest (technical or non-technical)
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="interest-add"
                      type="text"
                      value={interestInput}
                      onChange={(e) => setInterestInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag(interestInput, interests, setInterests, () =>
                            setInterestInput('')
                          );
                        }
                      }}
                      placeholder="Add an interest (e.g. Data Analytics, Product Strategy)"
                      className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addTag(interestInput, interests, setInterests, () =>
                          setInterestInput('')
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>

                  {interests.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {interests.map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() =>
                            removeTag(item, interests, setInterests)
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-900 hover:bg-slate-200"
                        >
                          {item}
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-3">
                    <p className="text-xs text-slate-500">Popular tracks:</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {SUGGESTED_INTERESTS.filter(
                        (s) => !interests.includes(s)
                      ).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setInterests([...interests, s])}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                        >
                          + {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <label
                    htmlFor="prof-goals"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Career Goals
                  </label>
                  <textarea
                    id="prof-goals"
                    rows={3}
                    value={careerGoals}
                    onChange={(e) => setCareerGoals(e.target.value)}
                    placeholder="e.g. I want to explore software engineering or data analyst roles and build enough skills to prepare for campus placements next year."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-exp"
                    className="block text-sm font-medium text-slate-800"
                  >
                    Projects, Internships, or Clubs (optional)
                  </label>
                  <textarea
                    id="prof-exp"
                    rows={3}
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    placeholder="Leave blank if you have none yet — beginners are fully supported."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="prof-time"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Daily Preparation Time Available
                    </label>
                    <span className="font-mono text-sm font-semibold text-teal-700 tabular-nums">
                      {dailyPrepMinutes} min / day
                    </span>
                  </div>
                  <input
                    id="prof-time"
                    type="range"
                    min={30}
                    max={240}
                    step={15}
                    value={dailyPrepMinutes}
                    onChange={(e) =>
                      setDailyPrepMinutes(Number(e.target.value))
                    }
                    className="mt-2 w-full accent-teal-600"
                  />
                  <div className="mt-1 flex justify-between font-mono text-xs text-slate-500 tabular-nums">
                    <span>30 min</span>
                    <span>90 min</span>
                    <span>150 min</span>
                    <span>240 min</span>
                  </div>
                </div>

                {isStandalone && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600">
                    <strong className="font-semibold text-slate-800">
                      Resume Upload is Always Optional:
                    </strong>{' '}
                    You can finish onboarding right now and use every AXIS tool
                    without a resume, or upload a PDF/DOCX in Resume Studio
                    whenever you are ready.
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
              <div>
                {step > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setStep((prev) => (prev - 1) as 1 | 2 | 3);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {step < 3 && isStandalone ? (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0B192C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#132540] whitespace-nowrap shrink-0"
                  >
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <>
                    {isStandalone && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave(true)}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
                      >
                        Save &amp; Upload Optional Resume
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSave(false)}
                      className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Check className="h-4 w-4" />
                      {saving
                        ? 'Saving Profile...'
                        : isStandalone
                        ? 'Save & Enter Dashboard'
                        : 'Save Changes'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
