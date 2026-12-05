import type {
  AgentRunRecord,
  AssessmentRecord,
  AuthUser,
  CareerDiscoveryRecord,
  DashboardSummary,
  InterviewType,
  MockInterviewRecord,
  RealityCheckRecord,
  ResumeRecord,
  RoadmapRecord,
  StudentCategory,
  StudentProfile,
  SystemStatus,
} from '../types/axis';

// In-memory auth token only (never persisted to localStorage or sessionStorage)
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed (${response.status}).`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return data as T;
}

export const api = {
  getSystemStatus: () => request<SystemStatus>('/api/system/status'),

  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    category: StudentCategory;
  }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<{ user: AuthUser }>('/api/auth/me'),

  updateProfile: (payload: {
    category: StudentCategory;
    selectedRole?: string;
    onboardingCompleted?: boolean;
    profile: StudentProfile;
  }) =>
    request<{ user: AuthUser }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getDashboard: () => request<DashboardSummary>('/api/dashboard'),

  getResume: () => request<{ resume: ResumeRecord | null }>('/api/resume'),

  uploadResume: (file: File) => {
    const formData = new FormData();
    formData.append('resume', file);
    return request<{ resume: ResumeRecord }>('/api/resume/upload', {
      method: 'POST',
      body: formData,
    });
  },

  deleteResume: () =>
    request<{ deleted: boolean }>('/api/resume', { method: 'DELETE' }),

  getCareers: () =>
    request<{ discovery: CareerDiscoveryRecord | null }>('/api/careers'),

  discoverCareers: () =>
    request<{ discovery: CareerDiscoveryRecord; selectedRole: string }>(
      '/api/careers/discover',
      { method: 'POST' }
    ),

  selectCareerRole: (roleTitle: string) =>
    request<{ selectedRole: string; user: AuthUser }>('/api/careers/select', {
      method: 'POST',
      body: JSON.stringify({ roleTitle }),
    }),

  getRealityChecks: () =>
    request<{ reports: RealityCheckRecord[] }>('/api/reality-check'),

  runRealityCheck: (roleTitle: string) =>
    request<{ report: RealityCheckRecord }>('/api/reality-check/analyze', {
      method: 'POST',
      body: JSON.stringify({ roleTitle }),
    }),

  getAssessments: () =>
    request<{ assessments: AssessmentRecord[] }>('/api/assessments'),

  generateAssessment: (payload: {
    roleTitle: string;
    difficulty: 'foundational' | 'intermediate' | 'placement_ready';
  }) =>
    request<{ assessment: AssessmentRecord }>('/api/assessments/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitAssessment: (
    assessmentId: string,
    answers: Array<{
      questionId: string;
      selectedOptionIndex?: number;
      textAnswer?: string;
    }>
  ) =>
    request<{ assessment: AssessmentRecord }>(
      `/api/assessments/${encodeURIComponent(assessmentId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({ answers }),
      }
    ),

  getRoadmaps: () =>
    request<{ roadmaps: RoadmapRecord[] }>('/api/roadmaps'),

  generateRoadmap: (payload: {
    roleTitle: string;
    durationDays: 7 | 30 | 60;
    dailyPrepMinutes?: number;
  }) =>
    request<{ roadmap: RoadmapRecord }>('/api/roadmaps/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleRoadmapTask: (
    roadmapId: string,
    taskId: string,
    completed: boolean
  ) =>
    request<{ roadmap: RoadmapRecord }>(
      `/api/roadmaps/${encodeURIComponent(roadmapId)}/tasks/${encodeURIComponent(
        taskId
      )}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      }
    ),

  getInterviews: () =>
    request<{ interviews: MockInterviewRecord[] }>('/api/interviews'),

  startInterview: (payload: {
    roleTitle: string;
    interviewType: InterviewType;
  }) =>
    request<{ interview: MockInterviewRecord }>('/api/interviews/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitInterviewAnswer: (
    interviewId: string,
    payload: { questionId: string; answer: string }
  ) =>
    request<{ interview: MockInterviewRecord }>(
      `/api/interviews/${encodeURIComponent(interviewId)}/answer`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getAgentRuns: () =>
    request<{ runs: AgentRunRecord[] }>('/api/agent/runs'),

  runAgentGoal: (goal: string) =>
    request<{ run: AgentRunRecord; user: AuthUser }>('/api/agent/run', {
      method: 'POST',
      body: JSON.stringify({ goal }),
    }),
};
