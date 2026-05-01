export type Role = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  intent?: string;
  source?: string;
  elapsedMs?: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: "recruiter" | "admin";
}

export interface AuthState {
  token: string;
  expiresAt: string;
  user: User;
}

export interface ConversationSession {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface UsageSummary {
  totals: {
    totalQueries: number;
    successfulQueries: number;
    averageLatencyMs: number;
    totalPromptChars: number;
    totalResponseChars: number;
  };
  byIntent: Array<{ intent: string; count: number }>;
}

export interface ChatResponse {
  sessionId: string;
  answer: string;
  format: "markdown";
  intent: string;
  params: Record<string, unknown>;
  data: unknown;
  suggestions: string[];
  meta: {
    source: "agent";
    userId: string;
    userName?: string;
    elapsedMs: number;
    generatedAt: string;
    steps?: number;
    toolCalls?: Array<{ name: string; args: Record<string, unknown> }>;
  };
}
