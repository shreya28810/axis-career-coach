import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  passwordSalt: string;
  category: 'beginner' | 'placement_aspirant';
  onboardingCompleted: boolean;
  selectedRole: string;
  profile: {
    fullName: string;
    degree: string;
    branch: string;
    college: string;
    academicYear: string;
    graduationYear: string;
    skills: string[];
    interests: string[];
    careerGoals: string;
    experience: string;
    dailyPrepMinutes: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    passwordSalt: { type: String, required: true },
    category: {
      type: String,
      enum: ['beginner', 'placement_aspirant'],
      default: 'beginner',
    },
    onboardingCompleted: { type: Boolean, default: false },
    selectedRole: { type: String, default: '' },
    profile: {
      fullName: { type: String, default: '' },
      degree: { type: String, default: '' },
      branch: { type: String, default: '' },
      college: { type: String, default: '' },
      academicYear: { type: String, default: '' },
      graduationYear: { type: String, default: '' },
      skills: { type: [String], default: [] },
      interests: { type: [String], default: [] },
      careerGoals: { type: String, default: '' },
      experience: { type: String, default: '' },
      dailyPrepMinutes: { type: Number, default: 60 },
    },
  },
  { timestamps: true }
);

export interface IResume extends Document {
  userId: mongoose.Types.ObjectId;
  fileName: string;
  mimeType: string;
  fileSize: number;
  extractedText: string;
  analysis: {
    summary: string;
    extractedSkills: string[];
    education: string[];
    projects: Array<{
      name: string;
      description: string;
      technologies: string[];
    }>;
    internships: Array<{
      role: string;
      organization: string;
      highlights: string;
    }>;
    strengths: string[];
    improvements: string[];
    responsibleAiNote: string;
  };
  uploadedAt: Date;
}

const ResumeSchema = new Schema<IResume>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    extractedText: { type: String, required: true },
    analysis: {
      summary: { type: String, default: '' },
      extractedSkills: { type: [String], default: [] },
      education: { type: [String], default: [] },
      projects: [
        {
          name: String,
          description: String,
          technologies: [String],
        },
      ],
      internships: [
        {
          role: String,
          organization: String,
          highlights: String,
        },
      ],
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
      responsibleAiNote: { type: String, default: '' },
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export interface ICareerDiscovery extends Document {
  userId: mongoose.Types.ObjectId;
  recommendations: Array<{
    title: string;
    category: 'technical' | 'non-technical' | 'hybrid';
    fitReasoning: string;
    overview: string;
    requiredSkills: string[];
    responsibilities: string[];
    prerequisites: string[];
    careerProgression: string[];
    beginnerFriendlyNote: string;
  }>;
  reasoningSummary: string;
  responsibleAiNote: string;
  generatedAt: Date;
}

const CareerDiscoverySchema = new Schema<ICareerDiscovery>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recommendations: [
      {
        title: String,
        category: {
          type: String,
          enum: ['technical', 'non-technical', 'hybrid'],
        },
        fitReasoning: String,
        overview: String,
        requiredSkills: [String],
        responsibilities: [String],
        prerequisites: [String],
        careerProgression: [String],
        beginnerFriendlyNote: String,
      },
    ],
    reasoningSummary: { type: String, default: '' },
    responsibleAiNote: { type: String, default: '' },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export interface IRealityCheck extends Document {
  userId: mongoose.Types.ObjectId;
  roleTitle: string;
  summary: string;
  readinessObservation: string;
  skillBreakdown: Array<{
    skill: string;
    importance: 'core' | 'important' | 'helpful';
    status: 'existing' | 'weak' | 'missing';
    evidenceSources: Array<
      'self_reported' | 'resume_mentioned' | 'assessment_demonstrated'
    >;
    evidenceDetail: string;
    actionTip: string;
  }>;
  verifiedFacts: string[];
  aiSuggestions: string[];
  responsibleAiNote: string;
  generatedAt: Date;
}

const RealityCheckSchema = new Schema<IRealityCheck>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roleTitle: { type: String, required: true },
    summary: { type: String, default: '' },
    readinessObservation: { type: String, default: '' },
    skillBreakdown: [
      {
        skill: String,
        importance: {
          type: String,
          enum: ['core', 'important', 'helpful'],
        },
        status: {
          type: String,
          enum: ['existing', 'weak', 'missing'],
        },
        evidenceSources: [
          {
            type: String,
            enum: [
              'self_reported',
              'resume_mentioned',
              'assessment_demonstrated',
            ],
          },
        ],
        evidenceDetail: String,
        actionTip: String,
      },
    ],
    verifiedFacts: { type: [String], default: [] },
    aiSuggestions: { type: [String], default: [] },
    responsibleAiNote: { type: String, default: '' },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export interface IAssessment extends Document {
  userId: mongoose.Types.ObjectId;
  roleTitle: string;
  difficulty: 'foundational' | 'intermediate' | 'placement_ready';
  status: 'in_progress' | 'completed';
  questions: Array<{
    id: string;
    type: 'aptitude' | 'technical' | 'logical' | 'scenario';
    format: 'mcq' | 'short_answer';
    skillTested: string;
    prompt: string;
    options: string[];
    correctOptionIndex: number | null;
    rubric: string;
    explanation: string;
  }>;
  answers: Array<{
    questionId: string;
    selectedOptionIndex?: number;
    textAnswer?: string;
  }>;
  scorePercent: number | null;
  earnedPoints: number | null;
  maxPoints: number | null;
  evaluations: Array<{
    questionId: string;
    isCorrect: boolean;
    score: number;
    maxScore: number;
    feedback: string;
    mistakeExplanation: string;
    correctReference: string;
  }>;
  demonstratedSkills: string[];
  weakSkills: string[];
  improvementAreas: string[];
  responsibleAiNote: string;
  createdAt: Date;
  completedAt: Date | null;
}

const AssessmentSchema = new Schema<IAssessment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roleTitle: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ['foundational', 'intermediate', 'placement_ready'],
      default: 'foundational',
    },
    status: {
      type: String,
      enum: ['in_progress', 'completed'],
      default: 'in_progress',
    },
    questions: [
      {
        id: String,
        type: {
          type: String,
          enum: ['aptitude', 'technical', 'logical', 'scenario'],
        },
        format: {
          type: String,
          enum: ['mcq', 'short_answer'],
        },
        skillTested: String,
        prompt: String,
        options: [String],
        correctOptionIndex: Number,
        rubric: String,
        explanation: String,
      },
    ],
    answers: [
      {
        questionId: String,
        selectedOptionIndex: Number,
        textAnswer: String,
      },
    ],
    scorePercent: { type: Number, default: null },
    earnedPoints: { type: Number, default: null },
    maxPoints: { type: Number, default: null },
    evaluations: [
      {
        questionId: String,
        isCorrect: Boolean,
        score: Number,
        maxScore: Number,
        feedback: String,
        mistakeExplanation: String,
        correctReference: String,
      },
    ],
    demonstratedSkills: { type: [String], default: [] },
    weakSkills: { type: [String], default: [] },
    improvementAreas: { type: [String], default: [] },
    responsibleAiNote: { type: String, default: '' },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export interface IRoadmap extends Document {
  userId: mongoose.Types.ObjectId;
  roleTitle: string;
  durationDays: 7 | 30 | 60;
  dailyPrepMinutes: number;
  summary: string;
  targetSkillGaps: string[];
  phases: Array<{
    phaseNumber: number;
    title: string;
    dayRange: string;
    focusArea: string;
    tasks: Array<{
      taskId: string;
      dayLabel: string;
      title: string;
      objective: string;
      estimatedMinutes: number;
      freeResources: Array<{
        title: string;
        provider: string;
        resourceType: string;
        searchQuery: string;
      }>;
      completed: boolean;
      completedAt: Date | null;
    }>;
  }>;
  responsibleAiNote: string;
  createdAt: Date;
  updatedAt: Date;
}

const RoadmapSchema = new Schema<IRoadmap>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roleTitle: { type: String, required: true },
    durationDays: { type: Number, enum: [7, 30, 60], required: true },
    dailyPrepMinutes: { type: Number, required: true },
    summary: { type: String, default: '' },
    targetSkillGaps: { type: [String], default: [] },
    phases: [
      {
        phaseNumber: Number,
        title: String,
        dayRange: String,
        focusArea: String,
        tasks: [
          {
            taskId: String,
            dayLabel: String,
            title: String,
            objective: String,
            estimatedMinutes: Number,
            freeResources: [
              {
                title: String,
                provider: String,
                resourceType: String,
                searchQuery: String,
              },
            ],
            completed: { type: Boolean, default: false },
            completedAt: { type: Date, default: null },
          },
        ],
      },
    ],
    responsibleAiNote: { type: String, default: '' },
  },
  { timestamps: true }
);

export interface IMockInterview extends Document {
  userId: mongoose.Types.ObjectId;
  roleTitle: string;
  interviewType: 'hr' | 'technical' | 'behavioral' | 'scenario';
  status: 'active' | 'completed';
  questions: Array<{
    questionId: string;
    category: string;
    prompt: string;
    focusArea: string;
    studentAnswer: string | null;
    answeredAt: Date | null;
    feedback: {
      correctness: { rating: string; comment: string };
      relevance: { rating: string; comment: string };
      clarity: { rating: string; comment: string };
      communication: { rating: string; comment: string };
      overallSummary: string;
      strengths: string[];
      improvements: string[];
      suggestedApproach: string;
    } | null;
  }>;
  responsibleAiNote: string;
  createdAt: Date;
  updatedAt: Date;
}

const MockInterviewSchema = new Schema<IMockInterview>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roleTitle: { type: String, required: true },
    interviewType: {
      type: String,
      enum: ['hr', 'technical', 'behavioral', 'scenario'],
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'completed'],
      default: 'active',
    },
    questions: [
      {
        questionId: String,
        category: String,
        prompt: String,
        focusArea: String,
        studentAnswer: { type: String, default: null },
        answeredAt: { type: Date, default: null },
        feedback: {
          type: {
            correctness: { rating: String, comment: String },
            relevance: { rating: String, comment: String },
            clarity: { rating: String, comment: String },
            communication: { rating: String, comment: String },
            overallSummary: String,
            strengths: [String],
            improvements: [String],
            suggestedApproach: String,
          },
          default: null,
        },
      },
    ],
    responsibleAiNote: { type: String, default: '' },
  },
  { timestamps: true }
);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export const ResumeModel: Model<IResume> =
  mongoose.models.Resume || mongoose.model<IResume>('Resume', ResumeSchema);

export const CareerDiscoveryModel: Model<ICareerDiscovery> =
  mongoose.models.CareerDiscovery ||
  mongoose.model<ICareerDiscovery>('CareerDiscovery', CareerDiscoverySchema);

export const RealityCheckModel: Model<IRealityCheck> =
  mongoose.models.RealityCheck ||
  mongoose.model<IRealityCheck>('RealityCheck', RealityCheckSchema);

export const AssessmentModel: Model<IAssessment> =
  mongoose.models.Assessment ||
  mongoose.model<IAssessment>('Assessment', AssessmentSchema);

export const RoadmapModel: Model<IRoadmap> =
  mongoose.models.Roadmap ||
  mongoose.model<IRoadmap>('Roadmap', RoadmapSchema);

export const MockInterviewModel: Model<IMockInterview> =
  mongoose.models.MockInterview ||
  mongoose.model<IMockInterview>('MockInterview', MockInterviewSchema);

export interface IAgentRun extends Document {
  userId: mongoose.Types.ObjectId;
  goal: string;
  reasoning: string;
  steps: Array<{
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
  }>;
  finalSummary: string;
  recommendedNextActions: string[];
  responsibleAiNote: string;
  createdAt: Date;
}

const AgentRunSchema = new Schema<IAgentRun>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    goal: { type: String, required: true },
    reasoning: { type: String, default: '' },
    steps: [
      {
        stepNumber: Number,
        tool: {
          type: String,
          enum: [
            'select_target_role',
            'run_career_discovery',
            'run_reality_check',
            'create_skillproof_assessment',
            'create_learning_roadmap',
            'create_mock_interview',
          ],
        },
        title: String,
        rationale: String,
        status: { type: String, enum: ['completed', 'failed'] },
        outcomeSummary: String,
        targetView: {
          type: String,
          enum: [
            'careers',
            'reality-check',
            'skillproof',
            'roadmap',
            'interview',
            'profile',
          ],
        },
        actionLabel: String,
        recordId: { type: String, default: null },
      },
    ],
    finalSummary: { type: String, default: '' },
    recommendedNextActions: { type: [String], default: [] },
    responsibleAiNote: { type: String, default: '' },
  },
  { timestamps: true }
);

export const AgentRunModel: Model<IAgentRun> =
  mongoose.models.AgentRun ||
  mongoose.model<IAgentRun>('AgentRun', AgentRunSchema);

