import { z } from 'zod';
import type { InterviewType, StudentCategory, StudentProfile } from '../src/types/axis.ts';

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-120b';

const RESPONSIBLE_AI_POLICY = `You are AXIS, a responsible Career and Placement Readiness Coach for college students.
Strict accuracy and ethics rules:
1. Never fabricate job openings, salary figures, hiring guarantees, company offers, or fake certifications.
2. Never invent URLs or broken links; when suggesting free learning resources, name well-known real platforms/topics and provide clean search queries.
3. Never treat self-reported skills or resume-mentioned skills as proven abilities—only assessment-demonstrated skills count as verified.
4. Never unfairly rank, label, or discourage students; use clear, encouraging, plain English.
5. Always explain the reasoning behind every recommendation and separate verified facts from AI suggestions.
6. Return ONLY valid JSON matching the exact schema requested, with no markdown code fences or extra prose.`;

export function getGroqConfig() {
  const apiKey = process.env.GROQ_API_KEY?.trim() || '';
  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
  const configured =
    apiKey.length > 0 &&
    !apiKey.includes('MY_GROQ_API_KEY') &&
    !apiKey.includes('YOUR_GROQ');

  return {
    configured,
    apiKey,
    model,
    statusLabel: configured ? 'Configured' : 'Not Configured',
  };
}

export class GroqConfigError extends Error {
  code = 'GROQ_NOT_CONFIGURED';
  constructor() {
    super(
      'GROQ_API_KEY is not configured in server environment variables. Add it in Settings -> Secrets to enable live AI guidance.'
    );
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryDelayMs(message: string, retryAfterHeader: string | null): number {
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader);
    if (!Number.isNaN(secs) && secs > 0) {
      return Math.min(Math.ceil(secs * 1000) + 400, 12000);
    }
  }
  const match = message.match(/try again in\s+(\d+(?:\.\d+)?)s/i);
  if (match) {
    const secs = Number(match[1]);
    if (!Number.isNaN(secs) && secs > 0) {
      return Math.min(Math.ceil(secs * 1000) + 400, 12000);
    }
  }
  return 4000;
}

async function callGroqJson<T>(
  schema: z.ZodType<T>,
  userPrompt: string,
  temperature = 0.35
): Promise<T> {
  const { configured, apiKey, model } = getGroqConfig();
  if (!configured) {
    throw new GroqConfigError();
  }

  let response: Response | null = null;
  let lastErrorMessage = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature,
        max_completion_tokens: 2400,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: RESPONSIBLE_AI_POLICY },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (response.ok) {
      break;
    }

    let rawDetail = `Status ${response.status}`;
    try {
      const errBody = (await response.json()) as {
        error?: { message?: string };
      };
      if (errBody?.error?.message) {
        rawDetail = errBody.error.message;
      }
    } catch {
      // Ignore unparseable error bodies
    }
    lastErrorMessage = rawDetail;

    if (response.status === 429 && attempt === 0) {
      const waitMs = parseRetryDelayMs(
        rawDetail,
        response.headers.get('retry-after')
      );
      await sleep(waitMs);
      continue;
    }

    if (response.status === 429) {
      throw new Error(
        'The AI service is temporarily rate-limited. Please wait a few seconds and try again.'
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'AI provider authentication failed. Please verify the configured server API key.'
      );
    }

    throw new Error(
      `AI generation failed (${response.status}). Please retry in a moment.`
    );
  }

  if (!response || !response.ok) {
    throw new Error(
      lastErrorMessage
        ? 'The AI service could not complete this request right now. Please try again.'
        : 'AI request failed. Please retry.'
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('The AI service returned an empty response. Please retry.');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(content);
  } catch {
    throw new Error('The AI service returned invalid JSON. Please try again.');
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error(
      `AI response validation failed: ${validated.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    );
  }

  return validated.data;
}

// 1. Resume Analysis
const ResumeAnalysisSchema = z.object({
  summary: z.string().min(10),
  extractedSkills: z.array(z.string()).default([]),
  education: z.array(z.string()).default([]),
  projects: z
    .array(
      z.object({
        name: z.string(),
        description: z.string(),
        technologies: z.array(z.string()).default([]),
      })
    )
    .default([]),
  internships: z
    .array(
      z.object({
        role: z.string(),
        organization: z.string(),
        highlights: z.string(),
      })
    )
    .default([]),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  responsibleAiNote: z
    .string()
    .default(
      'AI-generated resume review based strictly on extracted text. Resume-mentioned skills still require SkillProof verification.'
    ),
});

export async function analyzeResumeWithGroq(
  resumeText: string,
  profile: StudentProfile,
  category: StudentCategory
) {
  const prompt = `Analyze the following college student's resume text honestly and accurately. Do NOT invent projects, degrees, internships, or skills that are not present in the resume text.

Student context:
- Category: ${category === 'beginner' ? 'Beginner' : 'Placement Aspirant'}
- Degree / Branch: ${profile.degree || 'Not specified'} / ${profile.branch || 'Not specified'}
- Career Goals: ${profile.careerGoals || 'Exploring options'}

Extracted Resume Text:
"""
${resumeText}
"""

Return a JSON object with this exact shape:
{
  "summary": "2-3 sentence objective overview of what the resume currently shows",
  "extractedSkills": ["skill1", "skill2"],
  "education": ["degree/institution lines found in resume"],
  "projects": [{ "name": "string", "description": "string", "technologies": ["string"] }],
  "internships": [{ "role": "string", "organization": "string", "highlights": "string" }],
  "strengths": ["specific strengths present in the resume"],
  "improvements": ["concrete, actionable improvements in clarity, impact, and structure"],
  "responsibleAiNote": "brief note stating this is AI guidance based only on uploaded text and does not guarantee shortlisting"
}`;

  return callGroqJson(ResumeAnalysisSchema, prompt, 0.25);
}

// 2. Career Discovery
const StringStepsSchema = z.preprocess((val) => {
  if (typeof val === 'string') {
    return val
      .split(/\s*(?:->|→|=>|>)\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Array.isArray(val)) {
    return val
      .flatMap((item) =>
        typeof item === 'string'
          ? item
              .split(/\s*(?:->|→|=>)\s*/)
              .map((s) => s.trim())
              .filter(Boolean)
          : []
      )
      .filter(Boolean);
  }
  return [];
}, z.array(z.string()).min(1));

const CareerDiscoverySchema = z.object({
  reasoningSummary: z.string().min(10),
  recommendations: z
    .array(
      z.object({
        title: z.string().min(2),
        category: z.enum(['technical', 'non-technical', 'hybrid']),
        fitReasoning: z.string().min(10),
        overview: z.string().min(10),
        requiredSkills: z.array(z.string()).min(2),
        responsibilities: z.array(z.string()).min(2),
        prerequisites: z.array(z.string()).min(1),
        careerProgression: StringStepsSchema,
        beginnerFriendlyNote: z.string().min(5),
      })
    )
    .min(3),
  responsibleAiNote: z
    .string()
    .default(
      'AI-generated career suggestions tailored to your saved profile and assessment history. These are exploratory options, not placement guarantees.'
    ),
});

export async function discoverCareersWithGroq(input: {
  category: StudentCategory;
  profile: StudentProfile;
  resumeSkills: string[];
  demonstratedSkills: string[];
  weakSkills: string[];
}) {
  const prompt = `Recommend 5 well-matched career roles for this college student. Include BOTH technical roles and non-technical or hybrid roles (at least 2 technical and at least 2 non-technical or hybrid) based genuinely on their profile, interests, goals, and any assessment history. Never fabricate salary figures or specific job openings.

Student Profile:
- Category: ${input.category === 'beginner' ? 'Beginner (early exploration)' : 'Placement Aspirant (targeting placements)'}
- Name: ${input.profile.fullName}
- Degree & Branch: ${input.profile.degree}, ${input.profile.branch}
- Academic Year / Graduation: ${input.profile.academicYear} (Graduating ${input.profile.graduationYear})
- Self-Reported Skills: ${input.profile.skills.join(', ') || 'None listed yet'}
- Interests: ${input.profile.interests.join(', ') || 'General exploration'}
- Career Goals: ${input.profile.careerGoals || 'Exploring suitable career directions'}
- Prior Experience: ${input.profile.experience || 'None yet'}
- Daily Study Budget: ${input.profile.dailyPrepMinutes} minutes/day
- Resume-Mentioned Skills: ${input.resumeSkills.join(', ') || 'No resume uploaded (optional)'}
- SkillProof Assessment-Demonstrated Skills: ${input.demonstratedSkills.join(', ') || 'No assessments completed yet'}
- Assessment-Identified Weak Areas: ${input.weakSkills.join(', ') || 'None recorded yet'}

Return a JSON object with this exact shape:
{
  "reasoningSummary": "Plain-English explanation of how the student's profile, interests, and verified evidence shaped these options",
  "recommendations": [
    {
      "title": "Role Title",
      "category": "technical" | "non-technical" | "hybrid",
      "fitReasoning": "Specific reason this fits the student's actual profile",
      "overview": "Clear 2-sentence explanation of what this role does",
      "requiredSkills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5"],
      "responsibilities": ["Responsibility 1", "Responsibility 2", "Responsibility 3"],
      "prerequisites": ["Prerequisite 1", "Prerequisite 2"],
      "careerProgression": ["Entry-Level Role", "Mid-Level Role", "Senior Role"],
      "beginnerFriendlyNote": "Honest guidance for a student starting from their current stage"
    }
  ],
  "responsibleAiNote": "Clear reminder that recommendations are AI suggestions without placement guarantees"
}`;

  return callGroqJson(CareerDiscoverySchema, prompt, 0.4);
}

// 3. Career Reality Check
const RealityCheckSchema = z.object({
  summary: z.string().min(10),
  readinessObservation: z.string().min(10),
  skillBreakdown: z
    .array(
      z.object({
        skill: z.string().min(1),
        importance: z.enum(['core', 'important', 'helpful']),
        status: z.enum(['existing', 'weak', 'missing']),
        evidenceSources: z
          .array(
            z.enum([
              'self_reported',
              'resume_mentioned',
              'assessment_demonstrated',
            ])
          )
          .default([]),
        evidenceDetail: z.string().min(5),
        actionTip: z.string().min(5),
      })
    )
    .min(5),
  verifiedFacts: z.array(z.string()).min(1),
  aiSuggestions: z.array(z.string()).min(2),
  responsibleAiNote: z
    .string()
    .default(
      'Skills marked self-reported or resume-mentioned are unverified until demonstrated in a SkillProof assessment.'
    ),
});

export async function generateRealityCheckWithGroq(input: {
  roleTitle: string;
  category: StudentCategory;
  profile: StudentProfile;
  resumeSkills: string[];
  demonstratedSkills: string[];
  weakSkills: string[];
}) {
  const prompt = `Conduct an honest, transparent Career Reality Check comparing this student's actual skill records against entry-level requirements for the target role: "${input.roleTitle}".

CRITICAL PROVENANCE RULES:
- Clearly distinguish three evidence sources:
  1. "self_reported": listed only in the student's onboarding/profile form
  2. "resume_mentioned": extracted from the student's uploaded resume
  3. "assessment_demonstrated": proven through a completed SkillProof assessment
- NEVER mark a skill with "assessment_demonstrated" unless it actually appears in the Assessment-Demonstrated Skills list below.
- If a skill is only self-reported or resume-mentioned (and NOT assessment-demonstrated), explain in evidenceDetail that it is claimed/mentioned and recommend verifying it with SkillProof.
- Classify each required role skill honestly as "existing", "weak", or "missing".

Student Actual Evidence:
- Student Category: ${input.category === 'beginner' ? 'Beginner' : 'Placement Aspirant'}
- Degree / Branch: ${input.profile.degree} (${input.profile.branch})
- Self-Reported Skills: ${input.profile.skills.join(', ') || 'None'}
- Resume-Mentioned Skills: ${input.resumeSkills.join(', ') || 'None (no resume uploaded)'}
- Assessment-Demonstrated Skills (VERIFIED): ${input.demonstratedSkills.join(', ') || 'None yet'}
- Assessment-Identified Weak Skills: ${input.weakSkills.join(', ') || 'None yet'}
- Experience: ${input.profile.experience || 'None listed'}

Return a JSON object with this exact shape:
{
  "summary": "Balanced 2-3 sentence reality check for ${input.roleTitle}",
  "readinessObservation": "Constructive, non-judgmental assessment of current starting point",
  "skillBreakdown": [
    {
      "skill": "Required Role Skill Name",
      "importance": "core" | "important" | "helpful",
      "status": "existing" | "weak" | "missing",
      "evidenceSources": ["self_reported" | "resume_mentioned" | "assessment_demonstrated"],
      "evidenceDetail": "Exact factual note on where this skill appeared (or that no evidence exists yet)",
      "actionTip": "Concrete next step to build or verify this skill"
    }
  ],
  "verifiedFacts": ["Bullet list of verified facts strictly from saved profile, resume, or SkillProof records"],
  "aiSuggestions": ["Bullet list of AI coaching suggestions to close gaps"],
  "responsibleAiNote": "Clear distinction between verified facts and AI guidance"
}`;

  return callGroqJson(RealityCheckSchema, prompt, 0.25);
}

// 4. SkillProof Assessment Generation
const GeneratedAssessmentSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.string().min(1),
        type: z.enum(['aptitude', 'technical', 'logical', 'scenario']),
        format: z.enum(['mcq', 'short_answer']),
        skillTested: z.string().min(1),
        prompt: z.string().min(10),
        options: z.array(z.string()).default([]),
        correctOptionIndex: z.number().int().min(0).max(3).nullable(),
        rubric: z.string().default(''),
        explanation: z.string().min(5),
      })
    )
    .min(6),
  responsibleAiNote: z
    .string()
    .default(
      'AI-generated SkillProof practice assessment designed to evaluate role fundamentals and identify study gaps.'
    ),
});

export async function generateAssessmentWithGroq(input: {
  roleTitle: string;
  difficulty: 'foundational' | 'intermediate' | 'placement_ready';
  category: StudentCategory;
  profile: StudentProfile;
}) {
  const prompt = `Generate a role-specific SkillProof assessment for a college student targeting "${input.roleTitle}" at "${input.difficulty}" difficulty.

Create exactly 8 questions with this exact mix:
- 2 Aptitude MCQs (type: "aptitude", format: "mcq", 4 options, correctOptionIndex 0-3)
- 2 Logical Reasoning MCQs (type: "logical", format: "mcq", 4 options, correctOptionIndex 0-3)
- 2 Role-Specific Technical/Domain MCQs (type: "technical", format: "mcq", 4 options, correctOptionIndex 0-3)
- 2 Scenario-Based Short-Answer Questions (type: "scenario", format: "short_answer", options: [], correctOptionIndex: null, with a clear grading rubric)

Make questions practical, unambiguous, mathematically/factually accurate, and appropriate for a ${input.category === 'beginner' ? 'beginner college student' : 'campus placement aspirant'} studying ${input.profile.degree} (${input.profile.branch}).

Return a JSON object with this exact shape:
{
  "questions": [
    {
      "id": "q1",
      "type": "aptitude" | "logical" | "technical" | "scenario",
      "format": "mcq" | "short_answer",
      "skillTested": "Specific skill name",
      "prompt": "Clear question text",
      "options": ["Option A", "Option B", "Option C", "Option D"] or [],
      "correctOptionIndex": 0-3 or null,
      "rubric": "Key points expected in a strong answer (for scenario questions, or short note for MCQs)",
      "explanation": "Clear explanation of the correct reasoning"
    }
  ],
  "responsibleAiNote": "Reminder that SkillProof scores measure practice performance to guide study, not absolute student worth"
}`;

  return callGroqJson(GeneratedAssessmentSchema, prompt, 0.3);
}

// 5. SkillProof Scenario Evaluation
const ScenarioEvalSchema = z.object({
  evaluations: z.array(
    z.object({
      questionId: z.string(),
      score: z.number().min(0).max(10),
      isCorrect: z.boolean(),
      feedback: z.string().min(5),
      mistakeExplanation: z.string(),
      correctReference: z.string().min(5),
    })
  ),
  improvementAreas: z.array(z.string()).default([]),
});

export async function evaluateScenarioAnswersWithGroq(input: {
  roleTitle: string;
  items: Array<{
    questionId: string;
    skillTested: string;
    prompt: string;
    rubric: string;
    explanation: string;
    studentAnswer: string;
  }>;
  missedMcqSkills: string[];
}) {
  const prompt = `Evaluate the student's scenario-based short-answer responses for the "${input.roleTitle}" SkillProof assessment fairly and constructively.
Score each answer from 0 to 10 (mark isCorrect: true if score >= 6). If the student left an answer blank or very weak, score 0-2 and explain clearly what was missed without harsh language.

Scenario Items to Grade:
${JSON.stringify(input.items, null, 2)}

Additional skills missed on objective MCQs: ${input.missedMcqSkills.join(', ') || 'None'}

Return a JSON object with this exact shape:
{
  "evaluations": [
    {
      "questionId": "q7",
      "score": 0-10,
      "isCorrect": true | false,
      "feedback": "Constructive evaluation of what the student did well and missed",
      "mistakeExplanation": "Specific gap or mistake to fix (or empty string if strong)",
      "correctReference": "Concise model outline of a strong response"
    }
  ],
  "improvementAreas": ["3-5 concrete topic areas to prioritize next"]
}`;

  return callGroqJson(ScenarioEvalSchema, prompt, 0.2);
}

// 6. Personalized Learning Roadmap
const RoadmapSchema = z.object({
  summary: z.string().min(10),
  targetSkillGaps: z.array(z.string()).min(1),
  phases: z
    .array(
      z.object({
        phaseNumber: z.number().int().min(1),
        title: z.string().min(3),
        dayRange: z.string().min(2),
        focusArea: z.string().min(3),
        tasks: z
          .array(
            z.object({
              taskId: z.string().min(1),
              dayLabel: z.string().min(2),
              title: z.string().min(3),
              objective: z.string().min(5),
              estimatedMinutes: z.number().int().min(15).max(360),
              freeResources: z
                .array(
                  z.object({
                    title: z.string().min(2),
                    provider: z.string().min(2),
                    resourceType: z.string().min(2),
                    searchQuery: z.string().min(2),
                  })
                )
                .min(1),
            })
          )
          .min(2),
      })
    )
    .min(2),
  responsibleAiNote: z
    .string()
    .default(
      'AI-generated study plan tailored to your daily preparation time and skill gaps. Resources cite well-known free learning platforms without fabricating private links.'
    ),
});

export async function generateRoadmapWithGroq(input: {
  roleTitle: string;
  durationDays: 7 | 30 | 60;
  dailyPrepMinutes: number;
  category: StudentCategory;
  skillGaps: string[];
  existingSkills: string[];
  careerGoals: string;
}) {
  const phaseGuidance =
    input.durationDays === 7
      ? 'Create 3 phases covering Day 1-2, Day 3-5, and Day 6-7 with 7 daily tasks (Day 1 through Day 7).'
      : input.durationDays === 30
      ? 'Create 4 weekly phases (Days 1-7, Days 8-14, Days 15-21, Days 22-30) with 3-4 actionable milestone tasks per phase (12-16 tasks total).'
      : 'Create 4 structured phases (Days 1-15, Days 16-30, Days 31-45, Days 46-60) with 4 milestone tasks per phase (16 tasks total).';

  const prompt = `Build a practical, realistic ${input.durationDays}-day learning roadmap for a college student targeting "${input.roleTitle}".

Student Parameters:
- Category: ${input.category === 'beginner' ? 'Beginner' : 'Placement Aspirant'}
- Daily Available Preparation Time: ${input.dailyPrepMinutes} minutes per day (keep each task realistic for this budget)
- Priority Skill Gaps to Close: ${input.skillGaps.join(', ') || 'Core entry-level fundamentals for ' + input.roleTitle}
- Existing / Claimed Skills: ${input.existingSkills.join(', ') || 'Starting from basics'}
- Career Goal: ${input.careerGoals || 'Build job-ready fundamentals'}

Structure Requirement:
${phaseGuidance}
For freeResources, recommend real, widely available FREE resources (e.g., MDN Web Docs, freeCodeCamp, Khan Academy, MIT OpenCourseWare, Official Documentation, Kaggle Learn, CS50, NPTEL, Google Digital Garage) and include a clean searchQuery instead of inventing potentially broken URLs. Never promise placement.

Return a JSON object with this exact shape:
{
  "summary": "2-sentence overview of how this ${input.durationDays}-day plan fits their daily schedule",
  "targetSkillGaps": ["list of key gaps addressed"],
  "phases": [
    {
      "phaseNumber": 1,
      "title": "Phase Title",
      "dayRange": "Days 1-7",
      "focusArea": "Primary skill focus",
      "tasks": [
        {
          "taskId": "p1-t1",
          "dayLabel": "Day 1" or "Days 1-2",
          "title": "Specific action task title",
          "objective": "Clear measurable learning outcome",
          "estimatedMinutes": ${input.dailyPrepMinutes},
          "freeResources": [
            {
              "title": "Resource Topic Title",
              "provider": "Real Free Platform Name",
              "resourceType": "Documentation | Interactive Course | Practice | Lecture",
              "searchQuery": "clean search phrase to find this free resource"
            }
          ]
        }
      ]
    }
  ],
  "responsibleAiNote": "Clear note that this is AI study guidance and completion builds readiness without guaranteeing placement"
}`;

  return callGroqJson(RoadmapSchema, prompt, 0.35);
}

// 7. Mock Interview Question Generation
const InterviewQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        questionId: z.string().min(1),
        category: z.string().min(2),
        prompt: z.string().min(10),
        focusArea: z.string().min(2),
      })
    )
    .min(4),
  responsibleAiNote: z
    .string()
    .default(
      'AI-generated practice interview questions tailored to your selected role and mode. Practice feedback is coaching guidance, not an official hiring evaluation.'
    ),
});

export async function generateInterviewQuestionsWithGroq(input: {
  roleTitle: string;
  interviewType: InterviewType;
  category: StudentCategory;
  profile: StudentProfile;
}) {
  const typeLabelMap: Record<InterviewType, string> = {
    hr: 'HR & Motivation Interview',
    technical: 'Technical & Role-Fundamentals Interview',
    behavioral: 'Behavioral (STAR Method) Interview',
    scenario: 'Workplace Scenario & Problem-Solving Interview',
  };

  const prompt = `Generate 5 realistic, well-crafted campus placement mock interview questions for a college student targeting "${input.roleTitle}".

Interview Mode: ${typeLabelMap[input.interviewType]}
Student Context:
- Category: ${input.category === 'beginner' ? 'Beginner (encourage structured thinking at entry level)' : 'Placement Aspirant (campus interview standard)'}
- Degree / Branch: ${input.profile.degree} (${input.profile.branch})
- Self-Reported Skills: ${input.profile.skills.join(', ') || 'Foundational academic skills'}
- Experience: ${input.profile.experience || 'Academic projects / fresher'}

Return a JSON object with this exact shape:
{
  "questions": [
    {
      "questionId": "iq1",
      "category": "${typeLabelMap[input.interviewType]}",
      "prompt": "Clear, realistic interview question",
      "focusArea": "What skill or competency this question probes"
    }
  ],
  "responsibleAiNote": "Coaching disclaimer"
}`;

  return callGroqJson(InterviewQuestionsSchema, prompt, 0.4);
}

// 8. Mock Interview Answer Evaluation
const InterviewFeedbackSchema = z.object({
  correctness: z.object({
    rating: z.enum(['Strong', 'Solid', 'Developing', 'Needs Work']),
    comment: z.string().min(5),
  }),
  relevance: z.object({
    rating: z.enum(['Strong', 'Solid', 'Developing', 'Needs Work']),
    comment: z.string().min(5),
  }),
  clarity: z.object({
    rating: z.enum(['Strong', 'Solid', 'Developing', 'Needs Work']),
    comment: z.string().min(5),
  }),
  communication: z.object({
    rating: z.enum(['Strong', 'Solid', 'Developing', 'Needs Work']),
    comment: z.string().min(5),
  }),
  overallSummary: z.string().min(10),
  strengths: z.array(z.string()).min(1),
  improvements: z.array(z.string()).min(1),
  suggestedApproach: z.string().min(10),
});

export async function evaluateInterviewAnswerWithGroq(input: {
  roleTitle: string;
  interviewType: InterviewType;
  questionPrompt: string;
  focusArea: string;
  studentAnswer: string;
}) {
  const prompt = `Evaluate this student's text answer to a mock interview question for "${input.roleTitle}" (${input.interviewType} interview).
Be honest, constructive, and specific. Do NOT flatter very short or off-topic answers, and do NOT be harsh.

Question: "${input.questionPrompt}"
Focus Area: "${input.focusArea}"
Student's Answer:
"""
${input.studentAnswer}
"""

Rate each of the 4 dimensions using strictly one of: "Strong", "Solid", "Developing", "Needs Work".

Return a JSON object with this exact shape:
{
  "correctness": { "rating": "Strong" | "Solid" | "Developing" | "Needs Work", "comment": "Specific feedback on factual/conceptual accuracy" },
  "relevance": { "rating": "Strong" | "Solid" | "Developing" | "Needs Work", "comment": "How directly the answer addresses the question and role" },
  "clarity": { "rating": "Strong" | "Solid" | "Developing" | "Needs Work", "comment": "Structure, logic, and ease of following" },
  "communication": { "rating": "Strong" | "Solid" | "Developing" | "Needs Work", "comment": "Tone, conciseness, and professional phrasing" },
  "overallSummary": "2-sentence encouraging, honest synthesis",
  "strengths": ["1-3 specific things that worked well"],
  "improvements": ["2-3 concrete edits to strengthen the answer"],
  "suggestedApproach": "A concise outline or refined example structure the student can study"
}`;

  return callGroqJson(InterviewFeedbackSchema, prompt, 0.25);
}

// 9. Agentic AI Career Coach Planner & Synthesizer
const AgentPlannedActionSchema = z.object({
  tool: z.enum([
    'select_target_role',
    'run_career_discovery',
    'run_reality_check',
    'create_skillproof_assessment',
    'create_learning_roadmap',
    'create_mock_interview',
  ]),
  rationale: z.string().min(5),
  roleTitle: z.string().optional(),
  difficulty: z
    .enum(['foundational', 'intermediate', 'placement_ready'])
    .optional(),
  durationDays: z
    .preprocess((v) => (typeof v === 'string' ? Number(v) : v), z.union([z.literal(7), z.literal(30), z.literal(60)]))
    .optional(),
  interviewType: z
    .enum(['hr', 'technical', 'behavioral', 'scenario'])
    .optional(),
});

const AgentPlanSchema = z.object({
  reasoning: z.string().min(10),
  plannedActions: z.array(AgentPlannedActionSchema).max(3).default([]),
  directResponse: z.string().default(''),
  recommendedNextActions: z.array(z.string()).default([]),
  responsibleAiNote: z
    .string()
    .default(
      'Autonomous coaching plan generated from your saved AXIS profile and progress. All AI actions provide educational guidance without placement guarantees.'
    ),
});

export async function planAgentActionsWithGroq(input: {
  goal: string;
  category: StudentCategory;
  selectedRole: string;
  profile: StudentProfile;
  stateSummary: {
    hasResume: boolean;
    resumeSkillsCount: number;
    demonstratedSkills: string[];
    weakSkills: string[];
    hasCareers: boolean;
    hasRealityCheck: boolean;
    completedAssessmentsCount: number;
    latestAssessmentScore: number | null;
    activeRoadmapSummary: string | null;
    interviewsCount: number;
  };
}) {
  const prompt = `You are the AXIS Autonomous Career Readiness Agent. A student has given you a goal. Inspect their actual saved workspace state and decide which concrete AXIS tools to run autonomously on their behalf.

Available Tools (you may choose 0 to 3 tools; limit heavy generation tools to at most 2 per run so execution stays fast):
1. "select_target_role" (lightweight) — Sets the student's active target role. Params: { "roleTitle": "Role Name" }.
2. "run_career_discovery" (heavy) — Discovers 5 technical & non-technical career roles tailored to their profile. Params: none.
3. "run_reality_check" (heavy) — Runs a skill-gap audit comparing self-reported, resume-mentioned, and assessment-demonstrated skills against a role. Params: { "roleTitle": "Role Name" }.
4. "create_skillproof_assessment" (heavy) — Generates a ready-to-take 8-question SkillProof test (aptitude, logical, technical, scenario). Params: { "roleTitle": "Role Name", "difficulty": "foundational" | "intermediate" | "placement_ready" }.
5. "create_learning_roadmap" (heavy) — Builds a 7, 30, or 60-day study plan matched to skill gaps and daily prep minutes. Params: { "roleTitle": "Role Name", "durationDays": 7 | 30 | 60 }.
6. "create_mock_interview" (heavy) — Starts a 5-question HR, technical, behavioral, or scenario mock interview session. Params: { "roleTitle": "Role Name", "interviewType": "hr" | "technical" | "behavioral" | "scenario" }.

Rules:
- If the student asks you to take action (e.g. audit skills, build a roadmap, prepare for a role, start an assessment or mock interview, or set up their workspace from scratch), choose the most logical sequence of tools (e.g. select_target_role + run_reality_check + create_learning_roadmap, OR run_career_discovery, OR create_skillproof_assessment + create_mock_interview).
- Never include more than 2 heavy tools in plannedActions (select_target_role is lightweight and does not count against the 2-heavy-tool cap).
- If the student only asks an informational/strategy question that requires no new database artifacts, return plannedActions: [] and write a complete, evidence-grounded answer in directResponse.
- Never claim self-reported skills are verified unless listed in demonstratedSkills.

Student Goal:
"${input.goal}"

Live Saved Workspace State:
- Name: ${input.profile.fullName}
- Category: ${input.category === 'beginner' ? 'Beginner' : 'Placement Aspirant'}
- Degree / Branch: ${input.profile.degree}, ${input.profile.branch} (${input.profile.academicYear})
- Active Target Role: ${input.selectedRole || 'None selected yet'}
- Daily Study Budget: ${input.profile.dailyPrepMinutes} min/day
- Self-Reported Skills: ${input.profile.skills.join(', ') || 'None'}
- Interests: ${input.profile.interests.join(', ') || 'None'}
- Career Goals: ${input.profile.careerGoals || 'Not specified'}
- Resume Uploaded: ${input.stateSummary.hasResume ? `Yes (${input.stateSummary.resumeSkillsCount} resume-mentioned skills)` : 'No (optional)'}
- SkillProof Verified Skills: ${input.stateSummary.demonstratedSkills.join(', ') || 'None yet'}
- Assessment Weak Skills: ${input.stateSummary.weakSkills.join(', ') || 'None yet'}
- Existing Career Discovery: ${input.stateSummary.hasCareers ? 'Yes' : 'No'}
- Existing Reality Check: ${input.stateSummary.hasRealityCheck ? 'Yes' : 'No'}
- Completed SkillProof Tests: ${input.stateSummary.completedAssessmentsCount} (latest score: ${input.stateSummary.latestAssessmentScore ?? 'none'})
- Active Roadmap: ${input.stateSummary.activeRoadmapSummary || 'None'}
- Mock Interview Sessions: ${input.stateSummary.interviewsCount}

Return ONLY valid JSON:
{
  "reasoning": "2 sentences explaining what you observed in the student's live state and why you chose these steps",
  "plannedActions": [
    {
      "tool": "select_target_role" | "run_career_discovery" | "run_reality_check" | "create_skillproof_assessment" | "create_learning_roadmap" | "create_mock_interview",
      "rationale": "1 short sentence explaining why this tool is being executed",
      "roleTitle": "optional role title when required by tool",
      "difficulty": "foundational" | "intermediate" | "placement_ready",
      "durationDays": 7 | 30 | 60,
      "interviewType": "hr" | "technical" | "behavioral" | "scenario"
    }
  ],
  "directResponse": "Complete helpful summary if plannedActions is empty, otherwise a brief 1-sentence intro",
  "recommendedNextActions": ["2-3 concrete next steps the student should take"],
  "responsibleAiNote": "Clear reminder distinguishing verified records from AI coaching guidance"
}`;

  return callGroqJson(AgentPlanSchema, prompt, 0.25);
}

const AgentSynthesisSchema = z.object({
  finalSummary: z.string().min(10),
  recommendedNextActions: z.array(z.string()).min(1),
  responsibleAiNote: z
    .string()
    .default(
      'Autonomous coaching summary grounded strictly in the actions just executed and saved to your account.'
    ),
});

export async function synthesizeAgentRunWithGroq(input: {
  goal: string;
  reasoning: string;
  executedSteps: Array<{
    tool: string;
    status: string;
    outcomeSummary: string;
  }>;
}) {
  const prompt = `Summarize the completed autonomous AXIS Agent run for the student in plain, encouraging English. Strictly report only what actually succeeded or failed below—never fabricate extra results or promise placement.

Student Goal: "${input.goal}"
Agent Plan Reasoning: "${input.reasoning}"
Actual Tool Execution Results:
${JSON.stringify(input.executedSteps, null, 2)}

Return ONLY valid JSON:
{
  "finalSummary": "2-3 concise sentences explaining what was created/updated in their workspace and what it reveals",
  "recommendedNextActions": ["2-3 specific next actions to take inside AXIS right now"],
  "responsibleAiNote": "Brief reminder that AI actions provide structured study coaching, not placement guarantees"
}`;

  return callGroqJson(AgentSynthesisSchema, prompt, 0.25);
}

