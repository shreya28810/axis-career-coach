import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import mongoose from 'mongoose';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  hashPassword,
  requireAuth,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { connectToDatabase, getDbStatus } from './server/db.ts';
import {
  analyzeResumeWithGroq,
  discoverCareersWithGroq,
  evaluateInterviewAnswerWithGroq,
  evaluateScenarioAnswersWithGroq,
  generateAssessmentWithGroq,
  generateInterviewQuestionsWithGroq,
  generateRealityCheckWithGroq,
  generateRoadmapWithGroq,
  getGroqConfig,
  GroqConfigError,
  planAgentActionsWithGroq,
  synthesizeAgentRunWithGroq,
} from './server/groq.ts';
import {
  AgentRunModel,
  AssessmentModel,
  CareerDiscoveryModel,
  MockInterviewModel,
  RealityCheckModel,
  ResumeModel,
  RoadmapModel,
  UserModel,
  type IAssessment,
  type IUser,
} from './server/models.ts';
import {
  extractResumeText,
  MAX_RESUME_BYTES,
  validateResumeFile,
} from './server/resumeParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
export default app;
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
});

function serializeUser(user: IUser) {
  return {
    id: user._id.toString(),
    email: user.email,
    category: user.category,
    onboardingCompleted: user.onboardingCompleted,
    selectedRole: user.selectedRole || '',
    profile: {
      fullName: user.profile?.fullName || '',
      degree: user.profile?.degree || '',
      branch: user.profile?.branch || '',
      college: user.profile?.college || '',
      academicYear: user.profile?.academicYear || '',
      graduationYear: user.profile?.graduationYear || '',
      skills: user.profile?.skills || [],
      interests: user.profile?.interests || [],
      careerGoals: user.profile?.careerGoals || '',
      experience: user.profile?.experience || '',
      dailyPrepMinutes: user.profile?.dailyPrepMinutes || 60,
    },
    createdAt: user.createdAt.toISOString(),
  };
}

function serializeAssessmentForClient(doc: IAssessment) {
  return {
    id: doc._id.toString(),
    roleTitle: doc.roleTitle,
    difficulty: doc.difficulty,
    status: doc.status,
    questions: doc.questions.map((q) => ({
      id: q.id,
      type: q.type,
      format: q.format,
      skillTested: q.skillTested,
      prompt: q.prompt,
      options: q.options || [],
    })),
    answers: doc.answers || [],
    scorePercent: doc.scorePercent,
    earnedPoints: doc.earnedPoints,
    maxPoints: doc.maxPoints,
    evaluations: doc.status === 'completed' ? doc.evaluations || [] : [],
    demonstratedSkills: doc.demonstratedSkills || [],
    weakSkills: doc.weakSkills || [],
    improvementAreas: doc.improvementAreas || [],
    responsibleAiNote: doc.responsibleAiNote,
    createdAt: doc.createdAt.toISOString(),
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : null,
  };
}

async function ensureDbReady(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const connected = await connectToDatabase();
  if (!connected) {
    const status = getDbStatus();
    res.status(503).json({
      code: status.configured ? 'MONGODB_CONNECTION_ERROR' : 'MONGODB_NOT_CONFIGURED',
      error:
        status.error ||
        'MongoDB Atlas is not configured. Add MONGODB_URI in Settings -> Secrets to enable persistent storage.',
    });
    return;
  }
  next();
}

function handleRouteError(res: Response, err: unknown) {
  if (err instanceof GroqConfigError) {
    res.status(503).json({
      code: err.code,
      error: err.message,
    });
    return;
  }
  if (err instanceof z.ZodError) {
    res.status(400).json({
      error: err.issues.map((i) => i.message).join('. '),
    });
    return;
  }
  if (err instanceof multer.MulterError) {
    res.status(400).json({
      error:
        err.code === 'LIMIT_FILE_SIZE'
          ? 'File exceeds the 5 MB limit.'
          : err.message,
    });
    return;
  }
  const message =
    err instanceof Error ? err.message : 'An unexpected server error occurred.';
  res.status(500).json({ error: message });
}

async function collectUserSkillEvidence(userId: string) {
  const [resume, completedAssessments] = await Promise.all([
    ResumeModel.findOne({ userId }).lean(),
    AssessmentModel.find({ userId, status: 'completed' })
      .sort({ completedAt: -1 })
      .limit(10)
      .lean(),
  ]);

  const resumeSkills = Array.from(
    new Set((resume?.analysis?.extractedSkills || []).map((s) => s.trim()).filter(Boolean))
  );

  const demonstratedSet = new Set<string>();
  const weakSet = new Set<string>();

  for (const assess of completedAssessments) {
    for (const s of assess.demonstratedSkills || []) {
      if (s.trim()) demonstratedSet.add(s.trim());
    }
    for (const s of assess.weakSkills || []) {
      if (s.trim() && !demonstratedSet.has(s.trim())) {
        weakSet.add(s.trim());
      }
    }
  }

  return {
    resume,
    resumeSkills,
    demonstratedSkills: Array.from(demonstratedSet),
    weakSkills: Array.from(weakSet),
  };
}

// ---------- SYSTEM STATUS ----------
app.get('/api/system/status', async (_req: Request, res: Response) => {
  await connectToDatabase();
  const mongodb = getDbStatus();
  const groqCfg = getGroqConfig();

  res.json({
    mongodb,
    groq: {
      configured: groqCfg.configured,
      model: groqCfg.model,
      statusLabel: groqCfg.statusLabel,
    },
    ready: mongodb.connected && groqCfg.configured,
  });
});

// ---------- AUTH ROUTES ----------
const RegisterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128),
  fullName: z
    .string()
    .trim()
    .min(2, 'Please enter your full name.')
    .max(100),
  category: z.enum(['beginner', 'placement_aspirant']).default('beginner'),
});

app.post('/api/auth/register', ensureDbReady, async (req: Request, res: Response) => {
  try {
    const parsed = RegisterSchema.parse(req.body);
    const normalizedEmail = parsed.email.toLowerCase();

    const existing = await UserModel.findOne({ email: normalizedEmail });
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const { hash, salt } = hashPassword(parsed.password);
    const user = await UserModel.create({
      email: normalizedEmail,
      passwordHash: hash,
      passwordSalt: salt,
      category: parsed.category,
      onboardingCompleted: false,
      profile: {
        fullName: parsed.fullName,
        dailyPrepMinutes: 60,
      },
    });

    const token = signAuthToken(user._id.toString(), user.email);
    res.status(201).json({ token, user: serializeUser(user) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

const LoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Please enter your password.'),
});

app.post('/api/auth/login', ensureDbReady, async (req: Request, res: Response) => {
  try {
    const parsed = LoginSchema.parse(req.body);
    const normalizedEmail = parsed.email.toLowerCase();

    const user = await UserModel.findOne({ email: normalizedEmail });
    if (!user || !verifyPassword(parsed.password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signAuthToken(user._id.toString(), user.email);
    res.json({ token, user: serializeUser(user) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

app.get(
  '/api/auth/me',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ user: serializeUser(user) });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- PROFILE & ONBOARDING ----------
const ProfileUpdateSchema = z.object({
  category: z.enum(['beginner', 'placement_aspirant']),
  selectedRole: z.string().trim().max(120).optional(),
  onboardingCompleted: z.boolean().optional(),
  profile: z.object({
    fullName: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
    degree: z.string().trim().min(2, 'Please enter your degree.').max(100),
    branch: z.string().trim().min(2, 'Please enter your branch or major.').max(100),
    college: z.string().trim().min(2, 'Please enter your college name.').max(160),
    academicYear: z.string().trim().min(1, 'Select your academic year.').max(50),
    graduationYear: z.string().trim().min(4, 'Enter your expected graduation year.').max(10),
    skills: z.array(z.string().trim().min(1).max(60)).max(40),
    interests: z.array(z.string().trim().min(1).max(60)).max(25),
    careerGoals: z.string().trim().min(5, 'Share a short career goal.').max(600),
    experience: z.string().trim().max(800).default(''),
    dailyPrepMinutes: z.number().int().min(15).max(360),
  }),
});

app.put(
  '/api/profile',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = ProfileUpdateSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      user.category = parsed.category;
      if (typeof parsed.selectedRole === 'string') {
        user.selectedRole = parsed.selectedRole;
      }
      user.onboardingCompleted = parsed.onboardingCompleted ?? true;
      user.profile = {
        ...parsed.profile,
        skills: Array.from(new Set(parsed.profile.skills)),
        interests: Array.from(new Set(parsed.profile.interests)),
      };

      await user.save();
      res.json({ user: serializeUser(user) });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- OPTIONAL RESUME UPLOAD & ANALYSIS ----------
app.get(
  '/api/resume',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const resume = await ResumeModel.findOne({ userId: req.userId });
      if (!resume) {
        res.json({ resume: null });
        return;
      }
      res.json({
        resume: {
          id: resume._id.toString(),
          fileName: resume.fileName,
          mimeType: resume.mimeType,
          fileSize: resume.fileSize,
          extractedTextPreview: resume.extractedText.slice(0, 1200),
          analysis: resume.analysis,
          uploadedAt: resume.uploadedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

app.post(
  '/api/resume/upload',
  ensureDbReady,
  requireAuth,
  upload.single('resume'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select a PDF or DOCX resume file to upload.' });
        return;
      }

      const validation = validateResumeFile(
        file.originalname,
        file.mimetype,
        file.size
      );
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const extractedText = await extractResumeText(file.buffer, validation.ext);
      const analysis = await analyzeResumeWithGroq(
        extractedText,
        user.profile,
        user.category
      );

      const saved = await ResumeModel.findOneAndUpdate(
        { userId: user._id },
        {
          userId: user._id,
          fileName: path.basename(file.originalname),
          mimeType: file.mimetype,
          fileSize: file.size,
          extractedText,
          analysis,
          uploadedAt: new Date(),
        },
        { upsert: true, new: true }
      );

      res.json({
        resume: {
          id: saved._id.toString(),
          fileName: saved.fileName,
          mimeType: saved.mimeType,
          fileSize: saved.fileSize,
          extractedTextPreview: saved.extractedText.slice(0, 1200),
          analysis: saved.analysis,
          uploadedAt: saved.uploadedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

app.delete(
  '/api/resume',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      await ResumeModel.deleteOne({ userId: req.userId });
      res.json({ deleted: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- AI CAREER DISCOVERY ----------
app.get(
  '/api/careers',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const latest = await CareerDiscoveryModel.findOne({ userId: req.userId }).sort({
        generatedAt: -1,
      });
      if (!latest) {
        res.json({ discovery: null });
        return;
      }
      res.json({
        discovery: {
          id: latest._id.toString(),
          recommendations: latest.recommendations,
          reasoningSummary: latest.reasoningSummary,
          responsibleAiNote: latest.responsibleAiNote,
          generatedAt: latest.generatedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

app.post(
  '/api/careers/discover',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const { resumeSkills, demonstratedSkills, weakSkills } =
        await collectUserSkillEvidence(user._id.toString());

      const generated = await discoverCareersWithGroq({
        category: user.category,
        profile: user.profile,
        resumeSkills,
        demonstratedSkills,
        weakSkills,
      });

      const saved = await CareerDiscoveryModel.create({
        userId: user._id,
        recommendations: generated.recommendations,
        reasoningSummary: generated.reasoningSummary,
        responsibleAiNote: generated.responsibleAiNote,
        generatedAt: new Date(),
      });

      if (!user.selectedRole && generated.recommendations[0]?.title) {
        user.selectedRole = generated.recommendations[0].title;
        await user.save();
      }

      res.json({
        discovery: {
          id: saved._id.toString(),
          recommendations: saved.recommendations,
          reasoningSummary: saved.reasoningSummary,
          responsibleAiNote: saved.responsibleAiNote,
          generatedAt: saved.generatedAt.toISOString(),
        },
        selectedRole: user.selectedRole,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const SelectRoleSchema = z.object({
  roleTitle: z.string().trim().min(2, 'Please provide a role title.').max(120),
});

app.post(
  '/api/careers/select',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = SelectRoleSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      user.selectedRole = parsed.roleTitle;
      await user.save();
      res.json({ selectedRole: user.selectedRole, user: serializeUser(user) });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- CAREER REALITY CHECK ----------
app.get(
  '/api/reality-check',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const reports = await RealityCheckModel.find({ userId: req.userId })
        .sort({ generatedAt: -1 })
        .limit(8);

      res.json({
        reports: reports.map((r) => ({
          id: r._id.toString(),
          roleTitle: r.roleTitle,
          summary: r.summary,
          readinessObservation: r.readinessObservation,
          skillBreakdown: r.skillBreakdown,
          verifiedFacts: r.verifiedFacts,
          aiSuggestions: r.aiSuggestions,
          responsibleAiNote: r.responsibleAiNote,
          generatedAt: r.generatedAt.toISOString(),
        })),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const RealityCheckRequestSchema = z.object({
  roleTitle: z.string().trim().min(2, 'Select or enter a target role.').max(120),
});

app.post(
  '/api/reality-check/analyze',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = RealityCheckRequestSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const { resumeSkills, demonstratedSkills, weakSkills } =
        await collectUserSkillEvidence(user._id.toString());

      const analysis = await generateRealityCheckWithGroq({
        roleTitle: parsed.roleTitle,
        category: user.category,
        profile: user.profile,
        resumeSkills,
        demonstratedSkills,
        weakSkills,
      });

      // Enforce strict truth on assessment_demonstrated provenance server-side
      const demoNormalized = new Set(
        demonstratedSkills.map((s) => s.toLowerCase())
      );
      const sanitizedBreakdown = analysis.skillBreakdown.map((item) => {
        const sources = item.evidenceSources.filter((src) => {
          if (src === 'assessment_demonstrated') {
            return (
              demoNormalized.size > 0 &&
              Array.from(demoNormalized).some(
                (ds) =>
                  ds.includes(item.skill.toLowerCase()) ||
                  item.skill.toLowerCase().includes(ds)
              )
            );
          }
          if (src === 'resume_mentioned') {
            return resumeSkills.length > 0;
          }
          return true;
        });
        return { ...item, evidenceSources: sources };
      });

      const saved = await RealityCheckModel.create({
        userId: user._id,
        roleTitle: parsed.roleTitle,
        summary: analysis.summary,
        readinessObservation: analysis.readinessObservation,
        skillBreakdown: sanitizedBreakdown,
        verifiedFacts: analysis.verifiedFacts,
        aiSuggestions: analysis.aiSuggestions,
        responsibleAiNote: analysis.responsibleAiNote,
        generatedAt: new Date(),
      });

      user.selectedRole = parsed.roleTitle;
      await user.save();

      res.json({
        report: {
          id: saved._id.toString(),
          roleTitle: saved.roleTitle,
          summary: saved.summary,
          readinessObservation: saved.readinessObservation,
          skillBreakdown: saved.skillBreakdown,
          verifiedFacts: saved.verifiedFacts,
          aiSuggestions: saved.aiSuggestions,
          responsibleAiNote: saved.responsibleAiNote,
          generatedAt: saved.generatedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- SKILLPROOF ASSESSMENTS ----------
app.get(
  '/api/assessments',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const list = await AssessmentModel.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .limit(15);

      res.json({
        assessments: list.map(serializeAssessmentForClient),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const GenerateAssessmentSchema = z.object({
  roleTitle: z.string().trim().min(2, 'Enter a role for the assessment.').max(120),
  difficulty: z
    .enum(['foundational', 'intermediate', 'placement_ready'])
    .default('foundational'),
});

app.post(
  '/api/assessments/generate',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = GenerateAssessmentSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const generated = await generateAssessmentWithGroq({
        roleTitle: parsed.roleTitle,
        difficulty: parsed.difficulty,
        category: user.category,
        profile: user.profile,
      });

      const saved = await AssessmentModel.create({
        userId: user._id,
        roleTitle: parsed.roleTitle,
        difficulty: parsed.difficulty,
        status: 'in_progress',
        questions: generated.questions.map((q, idx) => ({
          id: q.id || `q${idx + 1}`,
          type: q.type,
          format: q.format,
          skillTested: q.skillTested,
          prompt: q.prompt,
          options: q.format === 'mcq' ? q.options : [],
          correctOptionIndex:
            q.format === 'mcq' ? (q.correctOptionIndex ?? 0) : null,
          rubric: q.rubric || '',
          explanation: q.explanation,
        })),
        answers: [],
        responsibleAiNote: generated.responsibleAiNote,
      });

      user.selectedRole = parsed.roleTitle;
      await user.save();

      res.status(201).json({
        assessment: serializeAssessmentForClient(saved),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const SubmitAssessmentSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string().min(1),
      selectedOptionIndex: z.number().int().min(0).max(3).optional(),
      textAnswer: z.string().max(3000).optional(),
    })
  ),
});

app.post(
  '/api/assessments/:id/submit',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid assessment ID.' });
        return;
      }

      const parsed = SubmitAssessmentSchema.parse(req.body);
      const assessment = await AssessmentModel.findOne({
        _id: id,
        userId: req.userId,
      });

      if (!assessment) {
        res.status(404).json({ error: 'Assessment not found.' });
        return;
      }

      const answerMap = new Map(
        parsed.answers.map((a) => [a.questionId, a])
      );

      const evaluations: IAssessment['evaluations'] = [];
      const scenarioItemsToGrade: Array<{
        questionId: string;
        skillTested: string;
        prompt: string;
        rubric: string;
        explanation: string;
        studentAnswer: string;
      }> = [];
      const demonstratedSet = new Set<string>();
      const weakSet = new Set<string>();

      let earnedPoints = 0;
      let maxPoints = 0;

      for (const q of assessment.questions) {
        const studentAns = answerMap.get(q.id);

        if (q.format === 'mcq') {
          maxPoints += 10;
          const selected = studentAns?.selectedOptionIndex;
          const correctIdx = q.correctOptionIndex ?? 0;
          const isCorrect = selected === correctIdx;
          const score = isCorrect ? 10 : 0;
          earnedPoints += score;

          if (isCorrect) {
            demonstratedSet.add(q.skillTested);
          } else {
            weakSet.add(q.skillTested);
          }

          const correctLabel = q.options[correctIdx] || `Option ${correctIdx + 1}`;
          evaluations.push({
            questionId: q.id,
            isCorrect,
            score,
            maxScore: 10,
            feedback: isCorrect
              ? `Correct — you demonstrated ${q.skillTested}.`
              : `Incorrect — review ${q.skillTested}.`,
            mistakeExplanation: isCorrect
              ? ''
              : selected === undefined
              ? 'No option was selected.'
              : `You selected "${q.options[selected] || 'another option'}", whereas the right answer is "${correctLabel}". ${q.explanation}`,
            correctReference: `${correctLabel} — ${q.explanation}`,
          });
        } else {
          maxPoints += 10;
          scenarioItemsToGrade.push({
            questionId: q.id,
            skillTested: q.skillTested,
            prompt: q.prompt,
            rubric: q.rubric,
            explanation: q.explanation,
            studentAnswer: (studentAns?.textAnswer || '').trim(),
          });
        }
      }

      let improvementAreas: string[] = [];

      if (scenarioItemsToGrade.length > 0) {
        const aiResult = await evaluateScenarioAnswersWithGroq({
          roleTitle: assessment.roleTitle,
          items: scenarioItemsToGrade,
          missedMcqSkills: Array.from(weakSet),
        });

        improvementAreas = aiResult.improvementAreas;

        for (const item of scenarioItemsToGrade) {
          const found = aiResult.evaluations.find(
            (e) => e.questionId === item.questionId
          );
          const score = found ? Math.round(found.score) : 0;
          const isCorrect = found ? found.isCorrect : false;
          earnedPoints += score;

          if (isCorrect) {
            demonstratedSet.add(item.skillTested);
          } else {
            weakSet.add(item.skillTested);
          }

          evaluations.push({
            questionId: item.questionId,
            isCorrect,
            score,
            maxScore: 10,
            feedback:
              found?.feedback ||
              'Evaluation recorded based on your written response.',
            mistakeExplanation: found?.mistakeExplanation || '',
            correctReference: found?.correctReference || item.explanation,
          });
        }
      }

      // Remove any skill from weakSet if it was demonstrated in another question
      for (const s of demonstratedSet) {
        weakSet.delete(s);
      }

      const scorePercent =
        maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;

      assessment.answers = parsed.answers;
      assessment.evaluations = evaluations;
      assessment.earnedPoints = earnedPoints;
      assessment.maxPoints = maxPoints;
      assessment.scorePercent = scorePercent;
      assessment.demonstratedSkills = Array.from(demonstratedSet);
      assessment.weakSkills = Array.from(weakSet);
      assessment.improvementAreas =
        improvementAreas.length > 0
          ? improvementAreas
          : Array.from(weakSet).map((s) => `Practice fundamentals of ${s}`);
      assessment.status = 'completed';
      assessment.completedAt = new Date();

      await assessment.save();

      res.json({
        assessment: serializeAssessmentForClient(assessment),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- PERSONALIZED LEARNING ROADMAP ----------
app.get(
  '/api/roadmaps',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const roadmaps = await RoadmapModel.find({ userId: req.userId })
        .sort({ updatedAt: -1 })
        .limit(10);

      res.json({
        roadmaps: roadmaps.map((r) => ({
          id: r._id.toString(),
          roleTitle: r.roleTitle,
          durationDays: r.durationDays,
          dailyPrepMinutes: r.dailyPrepMinutes,
          summary: r.summary,
          targetSkillGaps: r.targetSkillGaps,
          phases: r.phases.map((p) => ({
            phaseNumber: p.phaseNumber,
            title: p.title,
            dayRange: p.dayRange,
            focusArea: p.focusArea,
            tasks: p.tasks.map((t) => ({
              taskId: t.taskId,
              dayLabel: t.dayLabel,
              title: t.title,
              objective: t.objective,
              estimatedMinutes: t.estimatedMinutes,
              freeResources: t.freeResources,
              completed: Boolean(t.completed),
              completedAt: t.completedAt ? t.completedAt.toISOString() : null,
            })),
          })),
          responsibleAiNote: r.responsibleAiNote,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        })),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const GenerateRoadmapSchema = z.object({
  roleTitle: z.string().trim().min(2, 'Enter a target role.').max(120),
  durationDays: z.union([z.literal(7), z.literal(30), z.literal(60)]),
  dailyPrepMinutes: z.number().int().min(15).max(360).optional(),
});

app.post(
  '/api/roadmaps/generate',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = GenerateRoadmapSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const [latestRealityCheck, evidence] = await Promise.all([
        RealityCheckModel.findOne({
          userId: user._id,
          roleTitle: parsed.roleTitle,
        }).sort({ generatedAt: -1 }),
        collectUserSkillEvidence(user._id.toString()),
      ]);

      const gapSkills = new Set<string>(evidence.weakSkills);
      if (latestRealityCheck) {
        for (const item of latestRealityCheck.skillBreakdown) {
          if (item.status === 'missing' || item.status === 'weak') {
            gapSkills.add(item.skill);
          }
        }
      }

      const dailyMinutes =
        parsed.dailyPrepMinutes || user.profile.dailyPrepMinutes || 60;

      const generated = await generateRoadmapWithGroq({
        roleTitle: parsed.roleTitle,
        durationDays: parsed.durationDays,
        dailyPrepMinutes: dailyMinutes,
        category: user.category,
        skillGaps: Array.from(gapSkills),
        existingSkills: Array.from(
          new Set([
            ...user.profile.skills,
            ...evidence.resumeSkills,
            ...evidence.demonstratedSkills,
          ])
        ),
        careerGoals: user.profile.careerGoals,
      });

      const saved = await RoadmapModel.create({
        userId: user._id,
        roleTitle: parsed.roleTitle,
        durationDays: parsed.durationDays,
        dailyPrepMinutes: dailyMinutes,
        summary: generated.summary,
        targetSkillGaps: generated.targetSkillGaps,
        phases: generated.phases.map((p, pIdx) => ({
          phaseNumber: p.phaseNumber || pIdx + 1,
          title: p.title,
          dayRange: p.dayRange,
          focusArea: p.focusArea,
          tasks: p.tasks.map((t, tIdx) => ({
            taskId: t.taskId || `p${pIdx + 1}-t${tIdx + 1}`,
            dayLabel: t.dayLabel,
            title: t.title,
            objective: t.objective,
            estimatedMinutes: t.estimatedMinutes,
            freeResources: t.freeResources,
            completed: false,
            completedAt: null,
          })),
        })),
        responsibleAiNote: generated.responsibleAiNote,
      });

      user.selectedRole = parsed.roleTitle;
      await user.save();

      res.status(201).json({
        roadmap: {
          id: saved._id.toString(),
          roleTitle: saved.roleTitle,
          durationDays: saved.durationDays,
          dailyPrepMinutes: saved.dailyPrepMinutes,
          summary: saved.summary,
          targetSkillGaps: saved.targetSkillGaps,
          phases: saved.phases.map((p) => ({
            phaseNumber: p.phaseNumber,
            title: p.title,
            dayRange: p.dayRange,
            focusArea: p.focusArea,
            tasks: p.tasks.map((t) => ({
              taskId: t.taskId,
              dayLabel: t.dayLabel,
              title: t.title,
              objective: t.objective,
              estimatedMinutes: t.estimatedMinutes,
              freeResources: t.freeResources,
              completed: Boolean(t.completed),
              completedAt: t.completedAt ? t.completedAt.toISOString() : null,
            })),
          })),
          responsibleAiNote: saved.responsibleAiNote,
          createdAt: saved.createdAt.toISOString(),
          updatedAt: saved.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const ToggleTaskSchema = z.object({
  completed: z.boolean(),
});

app.patch(
  '/api/roadmaps/:id/tasks/:taskId',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id, taskId } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid roadmap ID.' });
        return;
      }

      const parsed = ToggleTaskSchema.parse(req.body);
      const roadmap = await RoadmapModel.findOne({
        _id: id,
        userId: req.userId,
      });

      if (!roadmap) {
        res.status(404).json({ error: 'Roadmap not found.' });
        return;
      }

      let found = false;
      for (const phase of roadmap.phases) {
        for (const task of phase.tasks) {
          if (task.taskId === taskId) {
            task.completed = parsed.completed;
            task.completedAt = parsed.completed ? new Date() : null;
            found = true;
            break;
          }
        }
        if (found) break;
      }

      if (!found) {
        res.status(404).json({ error: 'Task not found in this roadmap.' });
        return;
      }

      roadmap.markModified('phases');
      await roadmap.save();

      res.json({
        roadmap: {
          id: roadmap._id.toString(),
          roleTitle: roadmap.roleTitle,
          durationDays: roadmap.durationDays,
          dailyPrepMinutes: roadmap.dailyPrepMinutes,
          summary: roadmap.summary,
          targetSkillGaps: roadmap.targetSkillGaps,
          phases: roadmap.phases.map((p) => ({
            phaseNumber: p.phaseNumber,
            title: p.title,
            dayRange: p.dayRange,
            focusArea: p.focusArea,
            tasks: p.tasks.map((t) => ({
              taskId: t.taskId,
              dayLabel: t.dayLabel,
              title: t.title,
              objective: t.objective,
              estimatedMinutes: t.estimatedMinutes,
              freeResources: t.freeResources,
              completed: Boolean(t.completed),
              completedAt: t.completedAt ? t.completedAt.toISOString() : null,
            })),
          })),
          responsibleAiNote: roadmap.responsibleAiNote,
          createdAt: roadmap.createdAt.toISOString(),
          updatedAt: roadmap.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- AI MOCK INTERVIEW ----------
app.get(
  '/api/interviews',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const sessions = await MockInterviewModel.find({ userId: req.userId })
        .sort({ updatedAt: -1 })
        .limit(12);

      res.json({
        interviews: sessions.map((s) => ({
          id: s._id.toString(),
          roleTitle: s.roleTitle,
          interviewType: s.interviewType,
          status: s.status,
          questions: s.questions.map((q) => ({
            questionId: q.questionId,
            category: q.category,
            prompt: q.prompt,
            focusArea: q.focusArea,
            studentAnswer: q.studentAnswer,
            answeredAt: q.answeredAt ? q.answeredAt.toISOString() : null,
            feedback: q.feedback,
          })),
          responsibleAiNote: s.responsibleAiNote,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const StartInterviewSchema = z.object({
  roleTitle: z.string().trim().min(2, 'Enter a target role.').max(120),
  interviewType: z.enum(['hr', 'technical', 'behavioral', 'scenario']),
});

app.post(
  '/api/interviews/start',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = StartInterviewSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const generated = await generateInterviewQuestionsWithGroq({
        roleTitle: parsed.roleTitle,
        interviewType: parsed.interviewType,
        category: user.category,
        profile: user.profile,
      });

      const saved = await MockInterviewModel.create({
        userId: user._id,
        roleTitle: parsed.roleTitle,
        interviewType: parsed.interviewType,
        status: 'active',
        questions: generated.questions.map((q, idx) => ({
          questionId: q.questionId || `iq${idx + 1}`,
          category: q.category,
          prompt: q.prompt,
          focusArea: q.focusArea,
          studentAnswer: null,
          answeredAt: null,
          feedback: null,
        })),
        responsibleAiNote: generated.responsibleAiNote,
      });

      user.selectedRole = parsed.roleTitle;
      await user.save();

      res.status(201).json({
        interview: {
          id: saved._id.toString(),
          roleTitle: saved.roleTitle,
          interviewType: saved.interviewType,
          status: saved.status,
          questions: saved.questions.map((q) => ({
            questionId: q.questionId,
            category: q.category,
            prompt: q.prompt,
            focusArea: q.focusArea,
            studentAnswer: q.studentAnswer,
            answeredAt: q.answeredAt ? q.answeredAt.toISOString() : null,
            feedback: q.feedback,
          })),
          responsibleAiNote: saved.responsibleAiNote,
          createdAt: saved.createdAt.toISOString(),
          updatedAt: saved.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const SubmitInterviewAnswerSchema = z.object({
  questionId: z.string().min(1),
  answer: z
    .string()
    .trim()
    .min(10, 'Please write a response of at least 10 characters.')
    .max(4000),
});

app.post(
  '/api/interviews/:id/answer',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400).json({ error: 'Invalid interview ID.' });
        return;
      }

      const parsed = SubmitInterviewAnswerSchema.parse(req.body);
      const session = await MockInterviewModel.findOne({
        _id: id,
        userId: req.userId,
      });

      if (!session) {
        res.status(404).json({ error: 'Mock interview session not found.' });
        return;
      }

      const targetQ = session.questions.find(
        (q) => q.questionId === parsed.questionId
      );
      if (!targetQ) {
        res.status(404).json({ error: 'Interview question not found.' });
        return;
      }

      const feedback = await evaluateInterviewAnswerWithGroq({
        roleTitle: session.roleTitle,
        interviewType: session.interviewType,
        questionPrompt: targetQ.prompt,
        focusArea: targetQ.focusArea,
        studentAnswer: parsed.answer,
      });

      targetQ.studentAnswer = parsed.answer;
      targetQ.answeredAt = new Date();
      targetQ.feedback = feedback;

      const allAnswered = session.questions.every((q) =>
        Boolean(q.studentAnswer)
      );
      if (allAnswered) {
        session.status = 'completed';
      }

      session.markModified('questions');
      await session.save();

      res.json({
        interview: {
          id: session._id.toString(),
          roleTitle: session.roleTitle,
          interviewType: session.interviewType,
          status: session.status,
          questions: session.questions.map((q) => ({
            questionId: q.questionId,
            category: q.category,
            prompt: q.prompt,
            focusArea: q.focusArea,
            studentAnswer: q.studentAnswer,
            answeredAt: q.answeredAt ? q.answeredAt.toISOString() : null,
            feedback: q.feedback,
          })),
          responsibleAiNote: session.responsibleAiNote,
          createdAt: session.createdAt.toISOString(),
          updatedAt: session.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- LIVE DASHBOARD SUMMARY ----------
app.get(
  '/api/dashboard',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const [
        evidence,
        latestCareers,
        latestRealityCheck,
        assessments,
        latestRoadmap,
        interviews,
      ] = await Promise.all([
        collectUserSkillEvidence(user._id.toString()),
        CareerDiscoveryModel.findOne({ userId: user._id }).sort({
          generatedAt: -1,
        }),
        RealityCheckModel.findOne({ userId: user._id }).sort({
          generatedAt: -1,
        }),
        AssessmentModel.find({ userId: user._id })
          .sort({ createdAt: -1 })
          .limit(6),
        RoadmapModel.findOne({ userId: user._id }).sort({ updatedAt: -1 }),
        MockInterviewModel.find({ userId: user._id })
          .sort({ updatedAt: -1 })
          .limit(5),
      ]);

      let activeRoadmapSummary = null;
      if (latestRoadmap) {
        const allTasks = latestRoadmap.phases.flatMap((p) => p.tasks);
        const completedTasks = allTasks.filter((t) => t.completed).length;
        const nextTask = allTasks.find((t) => !t.completed) || null;
        activeRoadmapSummary = {
          id: latestRoadmap._id.toString(),
          roleTitle: latestRoadmap.roleTitle,
          durationDays: latestRoadmap.durationDays,
          totalTasks: allTasks.length,
          completedTasks,
          completionPercent:
            allTasks.length > 0
              ? Math.round((completedTasks / allTasks.length) * 100)
              : 0,
          nextTask: nextTask
            ? {
                taskId: nextTask.taskId,
                dayLabel: nextTask.dayLabel,
                title: nextTask.title,
                objective: nextTask.objective,
                estimatedMinutes: nextTask.estimatedMinutes,
                freeResources: nextTask.freeResources,
                completed: Boolean(nextTask.completed),
                completedAt: nextTask.completedAt
                  ? nextTask.completedAt.toISOString()
                  : null,
              }
            : null,
          updatedAt: latestRoadmap.updatedAt.toISOString(),
        };
      }

      const nextSteps: Array<{
        title: string;
        description: string;
        targetView:
          | 'profile'
          | 'resume'
          | 'careers'
          | 'reality-check'
          | 'skillproof'
          | 'roadmap'
          | 'interview';
        actionLabel: string;
      }> = [];

      if (!latestCareers) {
        nextSteps.push({
          title: 'Explore matching career roles',
          description:
            'Run AI Career Discovery to see technical and non-technical roles aligned with your profile.',
          targetView: 'careers',
          actionLabel: 'Open Career Discovery',
        });
      }

      if (!latestRealityCheck) {
        nextSteps.push({
          title: 'Run a Career Reality Check',
          description:
            'Compare your current skills against target role requirements and separate claimed from proven skills.',
          targetView: 'reality-check',
          actionLabel: 'Check Skill Gaps',
        });
      }

      const hasCompletedAssessment = assessments.some(
        (a) => a.status === 'completed'
      );
      if (!hasCompletedAssessment) {
        nextSteps.push({
          title: 'Verify skills with SkillProof',
          description:
            'Take a role-specific aptitude, technical, logical, and scenario assessment to demonstrate ability.',
          targetView: 'skillproof',
          actionLabel: 'Start Assessment',
        });
      }

      if (!activeRoadmapSummary) {
        nextSteps.push({
          title: 'Generate your study roadmap',
          description: `Build a 7, 30, or 60-day plan matched to your ${user.profile.dailyPrepMinutes} min/day budget.`,
          targetView: 'roadmap',
          actionLabel: 'Create Roadmap',
        });
      } else if (activeRoadmapSummary.nextTask) {
        nextSteps.push({
          title: `Continue roadmap: ${activeRoadmapSummary.nextTask.title}`,
          description: `${activeRoadmapSummary.nextTask.dayLabel} · Estimated ${activeRoadmapSummary.nextTask.estimatedMinutes} min`,
          targetView: 'roadmap',
          actionLabel: 'Open Roadmap',
        });
      }

      if (interviews.length === 0) {
        nextSteps.push({
          title: 'Practice an AI Mock Interview',
          description:
            'Answer HR, technical, behavioral, or scenario questions and get feedback on clarity and accuracy.',
          targetView: 'interview',
          actionLabel: 'Start Mock Interview',
        });
      }

      res.json({
        user: serializeUser(user),
        hasResume: Boolean(evidence.resume),
        resumeSummary: evidence.resume
          ? {
              fileName: evidence.resume.fileName,
              extractedSkillCount: evidence.resumeSkills.length,
              uploadedAt: new Date(evidence.resume.uploadedAt).toISOString(),
            }
          : null,
        skillProvenanceCounts: {
          selfReported: user.profile.skills.length,
          resumeMentioned: evidence.resumeSkills.length,
          assessmentDemonstrated: evidence.demonstratedSkills.length,
        },
        latestCareers: latestCareers
          ? {
              id: latestCareers._id.toString(),
              recommendations: latestCareers.recommendations,
              reasoningSummary: latestCareers.reasoningSummary,
              responsibleAiNote: latestCareers.responsibleAiNote,
              generatedAt: latestCareers.generatedAt.toISOString(),
            }
          : null,
        latestRealityCheck: latestRealityCheck
          ? {
              id: latestRealityCheck._id.toString(),
              roleTitle: latestRealityCheck.roleTitle,
              summary: latestRealityCheck.summary,
              readinessObservation: latestRealityCheck.readinessObservation,
              skillBreakdown: latestRealityCheck.skillBreakdown,
              verifiedFacts: latestRealityCheck.verifiedFacts,
              aiSuggestions: latestRealityCheck.aiSuggestions,
              responsibleAiNote: latestRealityCheck.responsibleAiNote,
              generatedAt: latestRealityCheck.generatedAt.toISOString(),
            }
          : null,
        assessments: assessments.map((a) => ({
          id: a._id.toString(),
          roleTitle: a.roleTitle,
          difficulty: a.difficulty,
          status: a.status,
          scorePercent: a.scorePercent,
          demonstratedSkills: a.demonstratedSkills || [],
          weakSkills: a.weakSkills || [],
          createdAt: a.createdAt.toISOString(),
          completedAt: a.completedAt ? a.completedAt.toISOString() : null,
        })),
        activeRoadmap: activeRoadmapSummary,
        interviews: interviews.map((i) => ({
          id: i._id.toString(),
          roleTitle: i.roleTitle,
          interviewType: i.interviewType,
          answeredCount: i.questions.filter((q) => Boolean(q.studentAnswer))
            .length,
          totalCount: i.questions.length,
          status: i.status,
          createdAt: i.createdAt.toISOString(),
        })),
        nextSteps: nextSteps.slice(0, 4),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- AGENTIC AI CAREER COACH ----------
app.get(
  '/api/agent/runs',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const runs = await AgentRunModel.find({ userId: req.userId })
        .sort({ createdAt: -1 })
        .limit(12);

      res.json({
        runs: runs.map((r) => ({
          id: r._id.toString(),
          goal: r.goal,
          reasoning: r.reasoning,
          steps: r.steps,
          finalSummary: r.finalSummary,
          recommendedNextActions: r.recommendedNextActions,
          responsibleAiNote: r.responsibleAiNote,
          createdAt: r.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

const AgentRunRequestSchema = z.object({
  goal: z
    .string()
    .trim()
    .min(5, 'Describe a goal or coaching request of at least 5 characters.')
    .max(600),
});

app.post(
  '/api/agent/run',
  ensureDbReady,
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = AgentRunRequestSchema.parse(req.body);
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const [
        evidence,
        latestCareers,
        latestRealityCheck,
        assessments,
        latestRoadmap,
        interviewsCount,
      ] = await Promise.all([
        collectUserSkillEvidence(user._id.toString()),
        CareerDiscoveryModel.findOne({ userId: user._id }).sort({
          generatedAt: -1,
        }),
        RealityCheckModel.findOne({ userId: user._id }).sort({
          generatedAt: -1,
        }),
        AssessmentModel.find({ userId: user._id, status: 'completed' })
          .sort({ completedAt: -1 })
          .limit(5),
        RoadmapModel.findOne({ userId: user._id }).sort({ updatedAt: -1 }),
        MockInterviewModel.countDocuments({ userId: user._id }),
      ]);

      let activeRoadmapSummary: string | null = null;
      if (latestRoadmap) {
        const allTasks = latestRoadmap.phases.flatMap((p) => p.tasks);
        const done = allTasks.filter((t) => t.completed).length;
        activeRoadmapSummary = `${latestRoadmap.roleTitle} (${latestRoadmap.durationDays}d, ${done}/${allTasks.length} tasks completed)`;
      }

      const plan = await planAgentActionsWithGroq({
        goal: parsed.goal,
        category: user.category,
        selectedRole: user.selectedRole,
        profile: user.profile,
        stateSummary: {
          hasResume: Boolean(evidence.resume),
          resumeSkillsCount: evidence.resumeSkills.length,
          demonstratedSkills: evidence.demonstratedSkills,
          weakSkills: evidence.weakSkills,
          hasCareers: Boolean(latestCareers),
          hasRealityCheck: Boolean(latestRealityCheck),
          completedAssessmentsCount: assessments.length,
          latestAssessmentScore: assessments[0]?.scorePercent ?? null,
          activeRoadmapSummary,
          interviewsCount,
        },
      });

      const executedSteps: Array<{
        stepNumber: number;
        tool:
          | 'select_target_role'
          | 'run_career_discovery'
          | 'run_reality_check'
          | 'create_skillproof_assessment'
          | 'create_learning_roadmap'
          | 'create_mock_interview';
        title: string;
        rationale: string;
        status: 'completed' | 'failed';
        outcomeSummary: string;
        targetView:
          | 'careers'
          | 'reality-check'
          | 'skillproof'
          | 'roadmap'
          | 'interview'
          | 'profile';
        actionLabel: string;
        recordId: string | null;
      }> = [];

      // Cap heavy AI tool executions to at most 2 per autonomous run
      let heavyCount = 0;
      const filteredActions = plan.plannedActions.filter((action) => {
        if (action.tool === 'select_target_role') return true;
        if (heavyCount >= 2) return false;
        heavyCount += 1;
        return true;
      });

      let currentRole = user.selectedRole || '';
      const latestGapSkills = new Set<string>(evidence.weakSkills);
      if (latestRealityCheck) {
        for (const item of latestRealityCheck.skillBreakdown) {
          if (item.status === 'missing' || item.status === 'weak') {
            latestGapSkills.add(item.skill);
          }
        }
      }

      for (let i = 0; i < filteredActions.length; i++) {
        const action = filteredActions[i];
        const stepNumber = i + 1;
        const resolvedRole =
          action.roleTitle?.trim() ||
          currentRole ||
          latestCareers?.recommendations?.[0]?.title ||
          'Software Developer';

        try {
          if (action.tool === 'select_target_role') {
            user.selectedRole = resolvedRole;
            await user.save();
            currentRole = resolvedRole;

            executedSteps.push({
              stepNumber,
              tool: action.tool,
              title: `Set Target Role: ${resolvedRole}`,
              rationale: action.rationale,
              status: 'completed',
              outcomeSummary: `Updated your active target role to ${resolvedRole}.`,
              targetView: 'profile',
              actionLabel: 'View Profile',
              recordId: null,
            });
          } else if (action.tool === 'run_career_discovery') {
            const generated = await discoverCareersWithGroq({
              category: user.category,
              profile: user.profile,
              resumeSkills: evidence.resumeSkills,
              demonstratedSkills: evidence.demonstratedSkills,
              weakSkills: evidence.weakSkills,
            });
            const saved = await CareerDiscoveryModel.create({
              userId: user._id,
              recommendations: generated.recommendations,
              reasoningSummary: generated.reasoningSummary,
              responsibleAiNote: generated.responsibleAiNote,
              generatedAt: new Date(),
            });
            if (!user.selectedRole && generated.recommendations[0]?.title) {
              user.selectedRole = generated.recommendations[0].title;
              await user.save();
              currentRole = user.selectedRole;
            }
            const roleNames = generated.recommendations
              .slice(0, 3)
              .map((r) => r.title)
              .join(', ');

            executedSteps.push({
              stepNumber,
              tool: action.tool,
              title: 'Run AI Career Discovery',
              rationale: action.rationale,
              status: 'completed',
              outcomeSummary: `Generated ${generated.recommendations.length} matching career paths including ${roleNames}.`,
              targetView: 'careers',
              actionLabel: 'Open Career Discovery',
              recordId: saved._id.toString(),
            });
          } else if (action.tool === 'run_reality_check') {
            const analysis = await generateRealityCheckWithGroq({
              roleTitle: resolvedRole,
              category: user.category,
              profile: user.profile,
              resumeSkills: evidence.resumeSkills,
              demonstratedSkills: evidence.demonstratedSkills,
              weakSkills: evidence.weakSkills,
            });

            const demoNormalized = new Set(
              evidence.demonstratedSkills.map((s) => s.toLowerCase())
            );
            const sanitizedBreakdown = analysis.skillBreakdown.map((item) => {
              const sources = item.evidenceSources.filter((src) => {
                if (src === 'assessment_demonstrated') {
                  return (
                    demoNormalized.size > 0 &&
                    Array.from(demoNormalized).some(
                      (ds) =>
                        ds.includes(item.skill.toLowerCase()) ||
                        item.skill.toLowerCase().includes(ds)
                    )
                  );
                }
                if (src === 'resume_mentioned') {
                  return evidence.resumeSkills.length > 0;
                }
                return true;
              });
              return { ...item, evidenceSources: sources };
            });

            const saved = await RealityCheckModel.create({
              userId: user._id,
              roleTitle: resolvedRole,
              summary: analysis.summary,
              readinessObservation: analysis.readinessObservation,
              skillBreakdown: sanitizedBreakdown,
              verifiedFacts: analysis.verifiedFacts,
              aiSuggestions: analysis.aiSuggestions,
              responsibleAiNote: analysis.responsibleAiNote,
              generatedAt: new Date(),
            });

            user.selectedRole = resolvedRole;
            await user.save();
            currentRole = resolvedRole;

            for (const item of sanitizedBreakdown) {
              if (item.status === 'missing' || item.status === 'weak') {
                latestGapSkills.add(item.skill);
              }
            }

            const missingCount = sanitizedBreakdown.filter(
              (s) => s.status === 'missing'
            ).length;
            const weakCount = sanitizedBreakdown.filter(
              (s) => s.status === 'weak'
            ).length;

            executedSteps.push({
              stepNumber,
              tool: action.tool,
              title: `Career Reality Check: ${resolvedRole}`,
              rationale: action.rationale,
              status: 'completed',
              outcomeSummary: `Evaluated ${sanitizedBreakdown.length} role skills (${missingCount} missing, ${weakCount} weak/unverified).`,
              targetView: 'reality-check',
              actionLabel: 'View Reality Check',
              recordId: saved._id.toString(),
            });
          } else if (action.tool === 'create_skillproof_assessment') {
            const difficulty =
              action.difficulty ||
              (user.category === 'beginner' ? 'foundational' : 'intermediate');
            const generated = await generateAssessmentWithGroq({
              roleTitle: resolvedRole,
              difficulty,
              category: user.category,
              profile: user.profile,
            });
            const saved = await AssessmentModel.create({
              userId: user._id,
              roleTitle: resolvedRole,
              difficulty,
              status: 'in_progress',
              questions: generated.questions.map((q, idx) => ({
                id: q.id || `q${idx + 1}`,
                type: q.type,
                format: q.format,
                skillTested: q.skillTested,
                prompt: q.prompt,
                options: q.format === 'mcq' ? q.options : [],
                correctOptionIndex:
                  q.format === 'mcq' ? (q.correctOptionIndex ?? 0) : null,
                rubric: q.rubric || '',
                explanation: q.explanation,
              })),
              answers: [],
              responsibleAiNote: generated.responsibleAiNote,
            });

            user.selectedRole = resolvedRole;
            await user.save();
            currentRole = resolvedRole;

            executedSteps.push({
              stepNumber,
              tool: action.tool,
              title: `Create SkillProof Assessment: ${resolvedRole}`,
              rationale: action.rationale,
              status: 'completed',
              outcomeSummary: `Prepared an ${saved.questions.length}-question ${difficulty.replace('_', ' ')} SkillProof assessment ready to take.`,
              targetView: 'skillproof',
              actionLabel: 'Take SkillProof Test',
              recordId: saved._id.toString(),
            });
          } else if (action.tool === 'create_learning_roadmap') {
            const durationDays = action.durationDays || 30;
            const dailyMinutes = user.profile.dailyPrepMinutes || 60;
            const generated = await generateRoadmapWithGroq({
              roleTitle: resolvedRole,
              durationDays,
              dailyPrepMinutes: dailyMinutes,
              category: user.category,
              skillGaps: Array.from(latestGapSkills),
              existingSkills: Array.from(
                new Set([
                  ...user.profile.skills,
                  ...evidence.resumeSkills,
                  ...evidence.demonstratedSkills,
                ])
              ),
              careerGoals: user.profile.careerGoals,
            });
            const saved = await RoadmapModel.create({
              userId: user._id,
              roleTitle: resolvedRole,
              durationDays,
              dailyPrepMinutes: dailyMinutes,
              summary: generated.summary,
              targetSkillGaps: generated.targetSkillGaps,
              phases: generated.phases.map((p, pIdx) => ({
                phaseNumber: p.phaseNumber || pIdx + 1,
                title: p.title,
                dayRange: p.dayRange,
                focusArea: p.focusArea,
                tasks: p.tasks.map((t, tIdx) => ({
                  taskId: t.taskId || `p${pIdx + 1}-t${tIdx + 1}`,
                  dayLabel: t.dayLabel,
                  title: t.title,
                  objective: t.objective,
                  estimatedMinutes: t.estimatedMinutes,
                  freeResources: t.freeResources,
                  completed: false,
                  completedAt: null,
                })),
              })),
              responsibleAiNote: generated.responsibleAiNote,
            });

            user.selectedRole = resolvedRole;
            await user.save();
            currentRole = resolvedRole;

            const totalTasks = saved.phases.reduce(
              (acc, p) => acc + p.tasks.length,
              0
            );

            executedSteps.push({
              stepNumber,
              tool: action.tool,
              title: `Build ${durationDays}-Day Learning Roadmap`,
              rationale: action.rationale,
              status: 'completed',
              outcomeSummary: `Created a ${durationDays}-day roadmap for ${resolvedRole} with ${totalTasks} tasks sized to ${dailyMinutes} min/day.`,
              targetView: 'roadmap',
              actionLabel: 'Open Roadmap',
              recordId: saved._id.toString(),
            });
          } else if (action.tool === 'create_mock_interview') {
            const interviewType = action.interviewType || 'technical';
            const generated = await generateInterviewQuestionsWithGroq({
              roleTitle: resolvedRole,
              interviewType,
              category: user.category,
              profile: user.profile,
            });
            const saved = await MockInterviewModel.create({
              userId: user._id,
              roleTitle: resolvedRole,
              interviewType,
              status: 'active',
              questions: generated.questions.map((q, idx) => ({
                questionId: q.questionId || `iq${idx + 1}`,
                category: q.category,
                prompt: q.prompt,
                focusArea: q.focusArea,
                studentAnswer: null,
                answeredAt: null,
                feedback: null,
              })),
              responsibleAiNote: generated.responsibleAiNote,
            });

            user.selectedRole = resolvedRole;
            await user.save();
            currentRole = resolvedRole;

            executedSteps.push({
              stepNumber,
              tool: action.tool,
              title: `Start ${interviewType.toUpperCase()} Mock Interview`,
              rationale: action.rationale,
              status: 'completed',
              outcomeSummary: `Prepared ${saved.questions.length} ${interviewType} interview questions for ${resolvedRole}.`,
              targetView: 'interview',
              actionLabel: 'Open Mock Interview',
              recordId: saved._id.toString(),
            });
          }
        } catch (toolErr) {
          const msg =
            toolErr instanceof Error
              ? toolErr.message
              : 'Tool execution failed.';
          const fallbackViewMap = {
            select_target_role: 'profile',
            run_career_discovery: 'careers',
            run_reality_check: 'reality-check',
            create_skillproof_assessment: 'skillproof',
            create_learning_roadmap: 'roadmap',
            create_mock_interview: 'interview',
          } as const;

          executedSteps.push({
            stepNumber,
            tool: action.tool,
            title: `Tool step (${action.tool.replace(/_/g, ' ')})`,
            rationale: action.rationale,
            status: 'failed',
            outcomeSummary: msg,
            targetView: fallbackViewMap[action.tool],
            actionLabel: 'Open Module',
            recordId: null,
          });
        }
      }

      let finalSummary = plan.directResponse || plan.reasoning;
      let recommendedNextActions = plan.recommendedNextActions;
      let responsibleAiNote = plan.responsibleAiNote;

      if (executedSteps.length > 0) {
        try {
          const synth = await synthesizeAgentRunWithGroq({
            goal: parsed.goal,
            reasoning: plan.reasoning,
            executedSteps: executedSteps.map((s) => ({
              tool: s.tool,
              status: s.status,
              outcomeSummary: s.outcomeSummary,
            })),
          });
          finalSummary = synth.finalSummary;
          recommendedNextActions = synth.recommendedNextActions;
          responsibleAiNote = synth.responsibleAiNote;
        } catch {
          // Keep clean factual summary even if synthesis hits transient rate limit
          const succeeded = executedSteps.filter(
            (s) => s.status === 'completed'
          );
          finalSummary =
            succeeded.length > 0
              ? `Completed ${succeeded.length} autonomous action(s): ${succeeded
                  .map((s) => s.outcomeSummary)
                  .join(' ')}`
              : 'Some autonomous steps could not complete due to a temporary service limit. Please retry in a moment.';
        }
      }

      const savedRun = await AgentRunModel.create({
        userId: user._id,
        goal: parsed.goal,
        reasoning: plan.reasoning,
        steps: executedSteps,
        finalSummary,
        recommendedNextActions,
        responsibleAiNote,
      });

      res.status(201).json({
        run: {
          id: savedRun._id.toString(),
          goal: savedRun.goal,
          reasoning: savedRun.reasoning,
          steps: savedRun.steps,
          finalSummary: savedRun.finalSummary,
          recommendedNextActions: savedRun.recommendedNextActions,
          responsibleAiNote: savedRun.responsibleAiNote,
          createdAt: savedRun.createdAt.toISOString(),
        },
        user: serializeUser(user),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  }
);

// ---------- VITE / STATIC FRONTEND SERVING ----------
async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  // Attempt initial DB connection non-blockingly so server always starts
  connectToDatabase().catch(() => {
    // Reported cleanly through /api/system/status
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Serve a clean no-WebSocket /@vite/client shim so styles and modules load
    // without failing on unreachable HMR WebSocket ports behind Cloud Run.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const data = {};
  return {
    get data() { return data; },
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AXIS server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VERCEL !== '1') {
  startServer();
}
