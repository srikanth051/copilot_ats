import type { AtsFunctionName } from "../types.js";

export interface AtsToolDefinition {
  name: AtsFunctionName;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LangChainFunctionTool {
  type: "function";
  function: {
    name: AtsFunctionName | "unknown_query";
    description: string;
    parameters: Record<string, unknown>;
  };
}

export const atsToolDefinitions: AtsToolDefinition[] = [
  {
    name: "getScheduledInterviews",
    description:
      "Return scheduled ATS interviews for a date or date range. Use for questions like who is interviewing today, tomorrow, or this week.",
    parameters: {
      type: "object",
      properties: {
        date: { type: "string", description: "Specific date as YYYY-MM-DD, today, tomorrow, or yesterday." },
        fromDate: { type: "string", description: "Start date as YYYY-MM-DD for a date range." },
        toDate: { type: "string", description: "End date as YYYY-MM-DD for a date range." },
        status: { type: "string", enum: ["scheduled", "completed", "cancelled"] }
      },
      additionalProperties: false
    }
  },
  {
    name: "getCandidateProfile",
    description:
      "Return a candidate profile with applications and interviews. Use when the user asks to pull up or find a candidate.",
    parameters: {
      type: "object",
      properties: {
        candidateId: { type: "string" },
        name: { type: "string", description: "Candidate full or partial name, for example John Doe." },
        email: { type: "string" }
      },
      additionalProperties: false
    }
  },
  {
    name: "getOpenPositions",
    description:
      "Return open jobs. Use when the user asks for open positions, open roles, or jobs by location or department.",
    parameters: {
      type: "object",
      properties: {
        location: { type: "string" },
        department: { type: "string" }
      },
      additionalProperties: false
    }
  },
  {
    name: "getApplicationsByJob",
    description:
      "Return applications for a job. Use when the user asks who applied to a role or wants candidates for a job.",
    parameters: {
      type: "object",
      properties: {
        jobId: { type: "string" },
        jobTitle: { type: "string" },
        location: { type: "string" },
        status: { type: "string", enum: ["active", "closed"] }
      },
      additionalProperties: false
    }
  },
  {
    name: "getHiringStats",
    description:
      "Return aggregate hiring pipeline statistics. Use for stats, funnel, pipeline, counts, or summary questions.",
    parameters: {
      type: "object",
      properties: {
        location: { type: "string" },
        fromDate: { type: "string" },
        toDate: { type: "string" }
      },
      additionalProperties: false
    }
  },
  {
    name: "getCandidatesByStatus",
    description:
      "Return candidates by ATS status. Use for questions like show candidates in offer, interviewing, screening, rejected, hired, new, or inactive.",
    parameters: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["new", "screening", "interviewing", "offer", "hired", "rejected", "inactive"]
        },
        location: { type: "string" }
      },
      required: ["status"],
      additionalProperties: false
    }
  },
  {
    name: "getUncontactedCandidates",
    description:
      "Return candidates not contacted in N days. Use for stale follow-up or uncontacted candidate questions.",
    parameters: {
      type: "object",
      properties: {
        days: {
          type: "integer",
          minimum: 1,
          maximum: 90,
          description: "Number of days since last contact. Defaults to 5."
        },
        status: {
          type: "string",
          enum: ["new", "screening", "interviewing", "offer", "hired", "rejected", "inactive"]
        },
        location: { type: "string" }
      },
      additionalProperties: false
    }
  }
];

export const atsLangChainTools: LangChainFunctionTool[] = [
  ...atsToolDefinitions.map((tool) => ({
    type: "function" as const,
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters
    }
  })),
  {
    type: "function",
    function: {
      name: "unknown_query",
      description:
        "Use when the query is not answerable by the ATS read-only functions, asks for data mutation, or is too ambiguous.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string" }
        },
        required: ["reason"],
        additionalProperties: false
      }
    }
  }
];
