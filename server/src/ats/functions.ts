import { z } from "zod";
import { addDaysIso, daysAgoIso, normalizeDateInput, todayIsoDate } from "../dateUtils.js";
import { queryRows } from "../db.js";
import type {
  ApplicationRow,
  AtsFunctionName,
  CandidateRow,
  InterviewRow,
  JobRow,
  UserId
} from "../types.js";

const statusSchema = z.enum([
  "new",
  "screening",
  "interviewing",
  "offer",
  "hired",
  "rejected",
  "inactive"
]);

const interviewStatusSchema = z.enum(["scheduled", "completed", "cancelled"]);

const scheduledInterviewsSchema = z
  .object({
    date: z.string().optional(),
    fromDate: z.string().optional(),
    toDate: z.string().optional(),
    status: interviewStatusSchema.optional()
  })
  .default({});

const candidateProfileSchema = z
  .object({
    candidateId: z.string().optional(),
    name: z.string().optional(),
    email: z.string().optional()
  })
  .default({});

const openPositionsSchema = z
  .object({
    location: z.string().optional(),
    department: z.string().optional()
  })
  .default({});

const applicationsByJobSchema = z
  .object({
    jobId: z.string().optional(),
    jobTitle: z.string().optional(),
    location: z.string().optional(),
    status: z.enum(["active", "closed"]).optional()
  })
  .default({});

const hiringStatsSchema = z
  .object({
    location: z.string().optional(),
    fromDate: z.string().optional(),
    toDate: z.string().optional()
  })
  .default({});

const candidatesByStatusSchema = z.object({
  status: statusSchema,
  location: z.string().optional()
});

const uncontactedCandidatesSchema = z
  .object({
    days: z.coerce.number().int().min(1).max(90).default(5),
    status: statusSchema.optional(),
    location: z.string().optional()
  })
  .default({});

function like(value: string): string {
  return `%${value.trim().toLowerCase()}%`;
}

function normalizeOptionalText(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed || undefined;
}

function candidateSelect(): string {
  return `
    SELECT
      id,
      full_name,
      email,
      phone,
      location,
      status,
      source,
      current_title,
      years_experience,
      skills,
      last_contacted_at,
      owner_name,
      created_at
    FROM candidates
  `;
}

export async function getScheduledInterviews(args: unknown, userId: UserId): Promise<{
  dateRange: { fromDate: string; toDate: string };
  interviews: InterviewRow[];
}> {
  const parsed = scheduledInterviewsSchema.parse(args);
  const date = normalizeDateInput(parsed.date);
  const fromDate = date ?? normalizeDateInput(parsed.fromDate) ?? todayIsoDate();
  const toDate = date ?? normalizeDateInput(parsed.toDate) ?? fromDate;
  const params: Record<string, string | number | null> = {
    $userId: userId,
    $fromDate: fromDate,
    $toDate: toDate
  };

  const conditions = [
    "i.user_id = $userId",
    "i.starts_on >= $fromDate",
    "i.starts_on <= $toDate"
  ];

  if (parsed.status) {
    params.$status = parsed.status;
    conditions.push("i.status = $status");
  }

  const interviews = await queryRows<InterviewRow>(
    `
      SELECT
        i.id,
        i.candidate_id,
        c.full_name AS candidate_name,
        i.job_id,
        j.title AS job_title,
        j.location,
        i.interview_type,
        i.starts_on,
        i.starts_at,
        i.duration_minutes,
        i.interviewer,
        i.status
      FROM interviews i
      JOIN candidates c ON c.id = i.candidate_id AND c.user_id = i.user_id
      JOIN jobs j ON j.id = i.job_id AND j.user_id = i.user_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY i.starts_on ASC, i.starts_at ASC
    `,
    params
  );

  return { dateRange: { fromDate, toDate }, interviews };
}

export async function getCandidateProfile(args: unknown, userId: UserId): Promise<{
  candidates: Array<CandidateRow & { applications: ApplicationRow[]; interviews: InterviewRow[] }>;
}> {
  const parsed = candidateProfileSchema.parse(args);
  const params: Record<string, string | number | null> = { $userId: userId };
  const conditions = ["user_id = $userId"];

  if (normalizeOptionalText(parsed.candidateId)) {
    params.$candidateId = parsed.candidateId!.trim();
    conditions.push("id = $candidateId");
  } else if (normalizeOptionalText(parsed.email)) {
    params.$email = parsed.email!.trim().toLowerCase();
    conditions.push("lower(email) = $email");
  } else if (normalizeOptionalText(parsed.name)) {
    params.$name = like(parsed.name!);
    conditions.push("lower(full_name) LIKE $name");
  } else {
    return { candidates: [] };
  }

  const candidates = await queryRows<CandidateRow>(
    `
      ${candidateSelect()}
      WHERE ${conditions.join(" AND ")}
      ORDER BY full_name ASC
      LIMIT 5
    `,
    params
  );

  const enriched = [];
  for (const candidate of candidates) {
    const scopedParams = { $userId: userId, $candidateId: candidate.id };
    const applications = await queryRows<ApplicationRow>(
      `
        SELECT
          a.id,
          a.candidate_id,
          c.full_name AS candidate_name,
          a.job_id,
          j.title AS job_title,
          j.location,
          a.status,
          a.stage,
          a.applied_at,
          a.score
        FROM applications a
        JOIN candidates c ON c.id = a.candidate_id AND c.user_id = a.user_id
        JOIN jobs j ON j.id = a.job_id AND j.user_id = a.user_id
        WHERE a.user_id = $userId AND a.candidate_id = $candidateId
        ORDER BY a.applied_at DESC
      `,
      scopedParams
    );

    const interviews = await queryRows<InterviewRow>(
      `
        SELECT
          i.id,
          i.candidate_id,
          c.full_name AS candidate_name,
          i.job_id,
          j.title AS job_title,
          j.location,
          i.interview_type,
          i.starts_on,
          i.starts_at,
          i.duration_minutes,
          i.interviewer,
          i.status
        FROM interviews i
        JOIN candidates c ON c.id = i.candidate_id AND c.user_id = i.user_id
        JOIN jobs j ON j.id = i.job_id AND j.user_id = i.user_id
        WHERE i.user_id = $userId AND i.candidate_id = $candidateId
        ORDER BY i.starts_on DESC, i.starts_at DESC
      `,
      scopedParams
    );

    enriched.push({ ...candidate, applications, interviews });
  }

  return { candidates: enriched };
}

export async function getOpenPositions(args: unknown, userId: UserId): Promise<{ jobs: JobRow[] }> {
  const parsed = openPositionsSchema.parse(args);
  const params: Record<string, string | number | null> = { $userId: userId };
  const conditions = ["user_id = $userId", "status = 'open'"];

  if (normalizeOptionalText(parsed.location)) {
    params.$location = like(parsed.location!);
    conditions.push("lower(location) LIKE $location");
  }
  if (normalizeOptionalText(parsed.department)) {
    params.$department = like(parsed.department!);
    conditions.push("lower(department) LIKE $department");
  }

  const jobs = await queryRows<JobRow>(
    `
      SELECT id, title, department, location, status, hiring_manager, opened_at
      FROM jobs
      WHERE ${conditions.join(" AND ")}
      ORDER BY opened_at DESC
    `,
    params
  );

  return { jobs };
}

export async function getApplicationsByJob(args: unknown, userId: UserId): Promise<{
  jobs: JobRow[];
  applications: ApplicationRow[];
}> {
  const parsed = applicationsByJobSchema.parse(args);
  const params: Record<string, string | number | null> = { $userId: userId };
  const jobConditions = ["user_id = $userId"];

  if (normalizeOptionalText(parsed.jobId)) {
    params.$jobId = parsed.jobId!.trim();
    jobConditions.push("id = $jobId");
  }
  if (normalizeOptionalText(parsed.jobTitle)) {
    params.$jobTitle = like(parsed.jobTitle!);
    jobConditions.push("lower(title) LIKE $jobTitle");
  }
  if (normalizeOptionalText(parsed.location)) {
    params.$location = like(parsed.location!);
    jobConditions.push("lower(location) LIKE $location");
  }

  const jobs = await queryRows<JobRow>(
    `
      SELECT id, title, department, location, status, hiring_manager, opened_at
      FROM jobs
      WHERE ${jobConditions.join(" AND ")}
      ORDER BY status ASC, opened_at DESC
      LIMIT 10
    `,
    params
  );

  if (jobs.length === 0) {
    return { jobs, applications: [] };
  }

  const appParams: Record<string, string | number | null> = { $userId: userId };
  const placeholders = jobs.map((job, index) => {
    const key = `$jobId${index}`;
    appParams[key] = job.id;
    return key;
  });
  const appConditions = [
    "a.user_id = $userId",
    `a.job_id IN (${placeholders.join(", ")})`
  ];

  if (parsed.status) {
    appParams.$status = parsed.status;
    appConditions.push("a.status = $status");
  }

  const applications = await queryRows<ApplicationRow>(
    `
      SELECT
        a.id,
        a.candidate_id,
        c.full_name AS candidate_name,
        a.job_id,
        j.title AS job_title,
        j.location,
        a.status,
        a.stage,
        a.applied_at,
        a.score
      FROM applications a
      JOIN candidates c ON c.id = a.candidate_id AND c.user_id = a.user_id
      JOIN jobs j ON j.id = a.job_id AND j.user_id = a.user_id
      WHERE ${appConditions.join(" AND ")}
      ORDER BY a.score DESC, a.applied_at DESC
    `,
    appParams
  );

  return { jobs, applications };
}

export async function getHiringStats(args: unknown, userId: UserId): Promise<{
  filters: { location?: string; fromDate: string; toDate: string };
  summary: {
    openPositions: number;
    activeApplications: number;
    scheduledInterviews: number;
    staleCandidates: number;
  };
  candidatesByStatus: Array<{ status: string; count: number }>;
  applicationsByStage: Array<{ stage: string; count: number }>;
}> {
  const parsed = hiringStatsSchema.parse(args);
  const fromDate = normalizeDateInput(parsed.fromDate) ?? addDaysIso(todayIsoDate(), -30);
  const toDate = normalizeDateInput(parsed.toDate) ?? todayIsoDate();
  const params: Record<string, string | number | null> = {
    $userId: userId,
    $fromDate: fromDate,
    $toDate: toDate,
    $staleCutoff: daysAgoIso(5)
  };
  const locationFilter = normalizeOptionalText(parsed.location);
  const jobLocationCondition = locationFilter ? "AND lower(location) LIKE $location" : "";
  const candidateLocationCondition = locationFilter ? "AND lower(location) LIKE $location" : "";
  const joinedLocationCondition = locationFilter ? "AND lower(j.location) LIKE $location" : "";

  if (locationFilter) {
    params.$location = like(locationFilter);
  }

  const [openPositions] = await queryRows<{ count: number }>(
    `
      SELECT count(*) AS count
      FROM jobs
      WHERE user_id = $userId AND status = 'open' ${jobLocationCondition}
    `,
    params
  );
  const [activeApplications] = await queryRows<{ count: number }>(
    `
      SELECT count(*) AS count
      FROM applications a
      JOIN jobs j ON j.id = a.job_id AND j.user_id = a.user_id
      WHERE a.user_id = $userId
        AND a.status = 'active'
        AND a.applied_at >= $fromDate
        AND a.applied_at <= $toDate
        ${joinedLocationCondition}
    `,
    params
  );
  const [scheduledInterviews] = await queryRows<{ count: number }>(
    `
      SELECT count(*) AS count
      FROM interviews i
      JOIN jobs j ON j.id = i.job_id AND j.user_id = i.user_id
      WHERE i.user_id = $userId
        AND i.status = 'scheduled'
        AND i.starts_on >= $fromDate
        AND i.starts_on <= $toDate
        ${joinedLocationCondition}
    `,
    params
  );
  const [staleCandidates] = await queryRows<{ count: number }>(
    `
      SELECT count(*) AS count
      FROM candidates
      WHERE user_id = $userId
        AND (last_contacted_at IS NULL OR last_contacted_at <= $staleCutoff)
        ${candidateLocationCondition}
    `,
    params
  );

  const candidatesByStatus = await queryRows<{ status: string; count: number }>(
    `
      SELECT status, count(*) AS count
      FROM candidates
      WHERE user_id = $userId ${candidateLocationCondition}
      GROUP BY status
      ORDER BY count DESC, status ASC
    `,
    params
  );

  const applicationsByStage = await queryRows<{ stage: string; count: number }>(
    `
      SELECT a.stage, count(*) AS count
      FROM applications a
      JOIN jobs j ON j.id = a.job_id AND j.user_id = a.user_id
      WHERE a.user_id = $userId
        AND a.applied_at >= $fromDate
        AND a.applied_at <= $toDate
        ${joinedLocationCondition}
      GROUP BY a.stage
      ORDER BY count DESC, a.stage ASC
    `,
    params
  );

  return {
    filters: { location: locationFilter, fromDate, toDate },
    summary: {
      openPositions: openPositions?.count ?? 0,
      activeApplications: activeApplications?.count ?? 0,
      scheduledInterviews: scheduledInterviews?.count ?? 0,
      staleCandidates: staleCandidates?.count ?? 0
    },
    candidatesByStatus,
    applicationsByStage
  };
}

export async function getCandidatesByStatus(args: unknown, userId: UserId): Promise<{
  status: string;
  candidates: CandidateRow[];
}> {
  const parsed = candidatesByStatusSchema.parse(args);
  const params: Record<string, string | number | null> = {
    $userId: userId,
    $status: parsed.status
  };
  const conditions = ["user_id = $userId", "status = $status"];

  if (normalizeOptionalText(parsed.location)) {
    params.$location = like(parsed.location!);
    conditions.push("lower(location) LIKE $location");
  }

  const candidates = await queryRows<CandidateRow>(
    `
      ${candidateSelect()}
      WHERE ${conditions.join(" AND ")}
      ORDER BY last_contacted_at ASC NULLS FIRST, full_name ASC
    `,
    params
  );

  return { status: parsed.status, candidates };
}

export async function getUncontactedCandidates(args: unknown, userId: UserId): Promise<{
  cutoffDate: string;
  candidates: CandidateRow[];
}> {
  const parsed = uncontactedCandidatesSchema.parse(args);
  const cutoffDate = daysAgoIso(parsed.days);
  const params: Record<string, string | number | null> = {
    $userId: userId,
    $cutoffDate: cutoffDate
  };
  const conditions = [
    "user_id = $userId",
    "(last_contacted_at IS NULL OR last_contacted_at <= $cutoffDate)"
  ];

  if (parsed.status) {
    params.$status = parsed.status;
    conditions.push("status = $status");
  }
  if (normalizeOptionalText(parsed.location)) {
    params.$location = like(parsed.location!);
    conditions.push("lower(location) LIKE $location");
  }

  const candidates = await queryRows<CandidateRow>(
    `
      ${candidateSelect()}
      WHERE ${conditions.join(" AND ")}
      ORDER BY last_contacted_at ASC NULLS FIRST, full_name ASC
    `,
    params
  );

  return { cutoffDate, candidates };
}

export async function executeAtsTool(
  name: AtsFunctionName,
  args: unknown,
  userId: UserId
): Promise<unknown> {
  switch (name) {
    case "getScheduledInterviews":
      return getScheduledInterviews(args, userId);
    case "getCandidateProfile":
      return getCandidateProfile(args, userId);
    case "getOpenPositions":
      return getOpenPositions(args, userId);
    case "getApplicationsByJob":
      return getApplicationsByJob(args, userId);
    case "getHiringStats":
      return getHiringStats(args, userId);
    case "getCandidatesByStatus":
      return getCandidatesByStatus(args, userId);
    case "getUncontactedCandidates":
      return getUncontactedCandidates(args, userId);
  }
}
