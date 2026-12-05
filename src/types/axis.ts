export type StudentCategory = 'beginner' | 'placement_aspirant';

export type SkillSource =
  | 'self_reported'
  | 'resume_mentioned'
  | 'assessment_demonstrated';

export interface StudentProfile {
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
}

export interface AuthUser {
  id: string;
  email: string;
  category: StudentCategory;
  onboardingCompleted: boolean;
  selectedRole: string;
  profile: StudentProfile;
  createdAt: string;
}

export interface SystemStatus {
  mongodb: {
    configured: boolean;
    connected: boolean;
    statusLabel: string;
    error: string | null;
  };
  groq: {
    configured: boolean;
    model: string;
    statusLabel: string;
  };
  ready: boolean;
}

export interface ResumeProject {
  name: string;
  description: string;
  technologies: string[];
}

export interface ResumeInternship {
  role: string;
  organization: string;
  highlights: string;
}

export interface ResumeAnalysisData {
  summary: string;
  extractedSkills: string[];
  education: string[];
  projects: ResumeProject[];
  internships: ResumeInternship[];
  strengths: string[];
  improvements: string[];
  responsibleAiNote: string;
}

export interface ResumeRecord {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  extractedTextPreview: string;
  analysis: ResumeAnalysisData;
  uploadedAt: string;
}

export interface CareerRoleRecommendation {
  title: string;
  category: 'technical' | 'non-technical' | 'hybrid';
  fitReasoning: string;
  overview: string;
  requiredSkills: string[];
  responsibilities: string[];
  prerequisites: string[];
  careerProgression: string[];
  beginnerFriendlyNote: string;
}

export interface CareerDiscoveryRecord {
  id: string;
  recommendations: CareerRoleRecommendation[];
  reasoningSummary: string;
  responsibleAiNote: string;
  generatedAt: string;
}

export interface SkillGapItem {
  skill: string;
  importance: 'core' | 'important' | 'helpful';
  status: 'existing' | 'weak' | 'missing';
  evidenceSources: SkillSource[];
  evidenceDetail: string;
  actionTip: string;
}

export interface RealityCheckRecord {
  id: string;
  roleTitle: string;
  summary: string;
  readinessObservation: string;
  skillBreakdown: SkillGapItem[];
  verifiedFacts: string[];
  aiSuggestions: string[];
  responsibleAiNote: string;
  generatedAt: string;
}

export interface AssessmentQuestion {
  id: string;
  type: 'aptitude' | 'technical' | 'logical' | 'scenario';
  format: 'mcq' | 'short_answer';
  skillTested: string;
  prompt: string;
  options: string[];
}

export interface AssessmentEvaluation {
  questionId: string;
  isCorrect: boolean;
  score: number;
  maxScore: number;
  feedback: string;
  mistakeExplanation: string;
  correctReference: string;
}

export interface AssessmentRecord {
  id: string;
  roleTitle: string;
  difficulty: 'foundational' | 'intermediate' | 'placement_ready';
  status: 'in_progress' | 'completed';
  questions: AssessmentQuestion[];
  answers: Array<{
    questionId: string;
    selectedOptionIndex?: number;
    textAnswer?: string;
  }>;
  scorePercent: number | null;
  earnedPoints: number | null;
  maxPoints: number | null;
  evaluations: AssessmentEvaluation[];
  demonstratedSkills: string[];
  weakSkills: string[];
  improvementAreas: string[];
  responsibleAiNote: string;
  createdAt: string;
  completedAt: string | null;
}

export interface RoadmapResource {
  title: string;
  provider: string;
  resourceType: string;
  searchQuery: string;
}

export interface RoadmapTask {
  taskId: string;
  dayLabel: string;
  title: string;
  objective: string;
  estimatedMinutes: number;
  freeResources: RoadmapResource[];
  completed: boolean;
  completedAt: string | null;
}

export interface RoadmapPhase {
  phaseNumber: number;
  title: string;
  dayRange: string;
  focusArea: string;
  tasks: RoadmapTask[];
}

export interface RoadmapRecord {
  id: string;
  roleTitle: string;
  durationDays: 7 | 30 | 60;
  dailyPrepMinutes: number;
  summary: string;
  targetSkillGaps: string[];
  phases: RoadmapPhase[];
  responsibleAiNote: string;
  createdAt: string;
  updatedAt: string;
}

export type InterviewType = 'hr' | 'technical' | 'behavioral' | 'scenario';

export interface InterviewFeedback {
  correctness: { rating: string; comment: string };
  relevance: { rating: string; comment: string };
  clarity: { rating: string; comment: string };
  communication: { rating: string; comment: string };
  overallSummary: string;
  strengths: string[];
  improvements: string[];
  suggestedApproach: string;
}

export interface InterviewQuestionItem {
  questionId: string;
  category: string;
  prompt: string;
  focusArea: string;
  studentAnswer: string | null;
  answeredAt: string | null;
  feedback: InterviewFeedback | null;
}

export interface MockInterviewRecord {
  id: string;
  roleTitle: string;
  interviewType: InterviewType;
  status: 'active' | 'completed';
  questions: InterviewQuestionItem[];
  responsibleAiNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  user: AuthUser;
  hasResume: boolean;
  resumeSummary: {
    fileName: string;
    extractedSkillCount: number;
    uploadedAt: string;
  } | null;
  skillProvenanceCounts: {
    selfReported: number;
    resumeMentioned: number;
    assessmentDemonstrated: number;
  };
  latestCareers: CareerDiscoveryRecord | null;
  latestRealityCheck: RealityCheckRecord | null;
  assessments: Array<{
    id: string;
    roleTitle: string;
    difficulty: string;
    status: string;
    scorePercent: number | null;
    demonstratedSkills: string[];
    weakSkills: string[];
    createdAt: string;
    completedAt: string | null;
  }>;
  activeRoadmap: {
    id: string;
    roleTitle: string;
    durationDays: 7 | 30 | 60;
    totalTasks: number;
    completedTasks: number;
    completionPercent: number;
    nextTask: RoadmapTask | null;
    updatedAt: string;
  } | null;
  interviews: Array<{
    id: string;
    roleTitle: string;
    interviewType: InterviewType;
    answeredCount: number;
    totalCount: number;
    status: string;
    createdAt: string;
  }>;
  nextSteps: Array<{
    title: string;
    description: string;
    targetView:
      | 'profile'
      | 'resume'
      | 'careers'
      | 'reality-check'
      | 'skillproof'
      | 'roadmap'
      | 'interview'
      | 'agent';
    actionLabel: string;
  }>;
}

export type AgentToolName =
  | 'select_target_role'
  | 'run_career_discovery'
  | 'run_reality_check'
  | 'create_skillproof_assessment'
  | 'create_learning_roadmap'
  | 'create_mock_interview';

export interface AgentToolStep {
  stepNumber: number;
  tool: AgentToolName;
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
}

export interface AgentRunRecord {
  id: string;
  goal: string;
  reasoning: string;
  steps: AgentToolStep[];
  finalSummary: string;
  recommendedNextActions: string[];
  responsibleAiNote: string;
  createdAt: string;
}

