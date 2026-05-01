import { tool } from "@langchain/core/tools";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import {
  getApplicationsByJob,
  getCandidateProfile,
  getCandidatesByStatus,
  getHiringStats,
  getOpenPositions,
  getScheduledInterviews,
  getUncontactedCandidates
} from "../ats/functions.js";

const dateString = z
  .string()
  .describe("YYYY-MM-DD, or one of: today, tomorrow, yesterday.");

const candidateStatus = z.enum([
  "new",
  "screening",
  "interviewing",
  "offer",
  "hired",
  "rejected",
  "inactive"
]);

function asJson(data: unknown): string {
  return JSON.stringify(data);
}

export function buildAtsTools(userId: string): StructuredToolInterface[] {
  return [
    tool(async (args) => asJson(await getScheduledInterviews(args, userId)), {
      name: "getScheduledInterviews",
      description:
        "Return scheduled ATS interviews for a date or date range. Use for questions like who is interviewing today, tomorrow, or this week.",
      schema: z.object({
        date: dateString.optional(),
        fromDate: dateString.optional(),
        toDate: dateString.optional(),
        status: z.enum(["scheduled", "completed", "cancelled"]).optional()
      })
    }),

    tool(async (args) => asJson(await getCandidateProfile(args, userId)), {
      name: "getCandidateProfile",
      description:
        "Return a candidate profile with applications and interviews. Use when the user asks to pull up or find a specific candidate by id, name, or email.",
      schema: z.object({
        candidateId: z.string().optional(),
        name: z
          .string()
          .optional()
          .describe("Candidate full or partial name, e.g. 'John Doe'."),
        email: z.string().optional()
      })
    }),

    tool(async (args) => asJson(await getOpenPositions(args, userId)), {
      name: "getOpenPositions",
      description:
        "Return open jobs. Use when the user asks for open positions, open roles, or jobs by location or department.",
      schema: z.object({
        location: z.string().optional(),
        department: z.string().optional()
      })
    }),

    tool(async (args) => asJson(await getApplicationsByJob(args, userId)), {
      name: "getApplicationsByJob",
      description:
        "Return applications for a job. Use when the user asks who applied to a role, or wants candidates for a specific job.",
      schema: z.object({
        jobId: z.string().optional(),
        jobTitle: z.string().optional(),
        location: z.string().optional(),
        status: z.enum(["active", "closed"]).optional()
      })
    }),

    tool(async (args) => asJson(await getHiringStats(args, userId)), {
      name: "getHiringStats",
      description:
        "Return aggregate hiring pipeline statistics. Use for stats, funnel, pipeline, counts, or summary questions.",
      schema: z.object({
        location: z.string().optional(),
        fromDate: dateString.optional(),
        toDate: dateString.optional()
      })
    }),

    tool(async (args) => asJson(await getCandidatesByStatus(args, userId)), {
      name: "getCandidatesByStatus",
      description:
        "Return candidates currently in a specific ATS status (offer, interviewing, screening, hired, rejected, new, inactive).",
      schema: z.object({
        status: candidateStatus,
        location: z.string().optional()
      })
    }),

    tool(async (args) => asJson(await getUncontactedCandidates(args, userId)), {
      name: "getUncontactedCandidates",
      description:
        "Return candidates not contacted in N days. Use for stale follow-up questions. Defaults to 5 days when unspecified.",
      schema: z.object({
        days: z.number().int().min(1).max(90).default(5),
        status: candidateStatus.optional(),
        location: z.string().optional()
      })
    })
  ];
}
