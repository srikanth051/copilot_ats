export type UserId = string;

export type AtsFunctionName =
  | "getScheduledInterviews"
  | "getCandidateProfile"
  | "getOpenPositions"
  | "getApplicationsByJob"
  | "getHiringStats"
  | "getCandidatesByStatus"
  | "getUncontactedCandidates";

export type IntentName = AtsFunctionName | "unknown";

export type RoutingSource = "agent";

export interface LlmUsage {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
  intent?: IntentName;
  arguments?: Record<string, unknown>;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: "recruiter" | "admin";
}

export interface UserRow extends AuthenticatedUser {
  password_hash: string;
  active: number;
}

export interface ConversationSessionRow {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatResponseBody {
  sessionId: string;
  answer: string;
  format: "markdown";
  intent: IntentName;
  params: Record<string, unknown>;
  data: unknown;
  suggestions: string[];
  meta: {
    source: RoutingSource;
    userId: string;
    userName?: string;
    elapsedMs: number;
    generatedAt: string;
    steps?: number;
    toolCalls?: Array<{ name: string; args: Record<string, unknown> }>;
  };
}

export interface CandidateRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  status: string;
  source: string;
  current_title: string;
  years_experience: number;
  skills: string;
  last_contacted_at: string | null;
  owner_name: string;
  created_at: string;
}

export interface JobRow {
  id: string;
  title: string;
  department: string;
  location: string;
  status: string;
  hiring_manager: string;
  opened_at: string;
}

export interface InterviewRow {
  id: string;
  candidate_id: string;
  candidate_name: string;
  job_id: string;
  job_title: string;
  location: string;
  interview_type: string;
  starts_on: string;
  starts_at: string;
  duration_minutes: number;
  interviewer: string;
  status: string;
}

export interface ApplicationRow {
  id: string;
  candidate_id: string;
  candidate_name: string;
  job_id: string;
  job_title: string;
  location: string;
  status: string;
  stage: string;
  applied_at: string;
  score: number;
}
