import type { Database } from "sql.js";
import { addDaysIso, todayIsoDate } from "../dateUtils.js";
import { hashPassword } from "../security/passwords.js";

type Scalar = string | number | null;

function insert(db: Database, table: string, rows: Record<string, Scalar>[]): void {
  if (rows.length === 0) return;

  const columns = Object.keys(rows[0]);
  const placeholders = columns.map((column) => `$${column}`).join(", ");
  const statement = db.prepare(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`
  );

  try {
    for (const row of rows) {
      const params = Object.fromEntries(
        columns.map((column) => [`$${column}`, row[column]])
      );
      statement.run(params);
    }
  } finally {
    statement.free();
  }
}

export function seedDatabase(db: Database): void {
  const today = todayIsoDate();

  insert(db, "users", [
    {
      id: "u1",
      email: "srikanth@example.com",
      password_hash: hashPassword("password123"),
      name: "Srikanth Recruiter",
      role: "recruiter",
      active: 1
    },
    {
      id: "u2",
      email: "maya@example.com",
      password_hash: hashPassword("password123"),
      name: "Maya Recruiter",
      role: "admin",
      active: 1
    }
  ]);

  insert(db, "candidates", [
    {
      id: "cand_001",
      user_id: "u1",
      full_name: "John Doe",
      email: "john.doe@example.com",
      phone: "+1 305-555-0198",
      location: "Miami",
      status: "interviewing",
      source: "LinkedIn",
      current_title: "Senior Frontend Engineer",
      years_experience: 8,
      skills: "React, TypeScript, Design Systems",
      last_contacted_at: addDaysIso(today, -2),
      owner_name: "Srikanth Recruiter",
      created_at: addDaysIso(today, -34)
    },
    {
      id: "cand_002",
      user_id: "u1",
      full_name: "Priya Raman",
      email: "priya.raman@example.com",
      phone: "+1 512-555-0134",
      location: "Austin",
      status: "screening",
      source: "Referral",
      current_title: "Product Manager",
      years_experience: 6,
      skills: "B2B SaaS, Roadmapping, Analytics",
      last_contacted_at: addDaysIso(today, -8),
      owner_name: "Srikanth Recruiter",
      created_at: addDaysIso(today, -20)
    },
    {
      id: "cand_003",
      user_id: "u1",
      full_name: "Marcus Lee",
      email: "marcus.lee@example.com",
      phone: "+1 206-555-0172",
      location: "Seattle",
      status: "offer",
      source: "Indeed",
      current_title: "Machine Learning Engineer",
      years_experience: 7,
      skills: "Python, LLM Evaluation, MLOps",
      last_contacted_at: addDaysIso(today, -1),
      owner_name: "Srikanth Recruiter",
      created_at: addDaysIso(today, -42)
    },
    {
      id: "cand_004",
      user_id: "u1",
      full_name: "Emily Carter",
      email: "emily.carter@example.com",
      phone: "+1 786-555-0165",
      location: "Miami",
      status: "new",
      source: "Career Site",
      current_title: "Customer Success Manager",
      years_experience: 5,
      skills: "Enterprise Accounts, Onboarding, Renewals",
      last_contacted_at: null,
      owner_name: "Srikanth Recruiter",
      created_at: addDaysIso(today, -6)
    },
    {
      id: "cand_005",
      user_id: "u1",
      full_name: "Aisha Khan",
      email: "aisha.khan@example.com",
      phone: "+1 646-555-0183",
      location: "New York",
      status: "interviewing",
      source: "LinkedIn",
      current_title: "Data Analyst",
      years_experience: 4,
      skills: "SQL, Tableau, Forecasting",
      last_contacted_at: addDaysIso(today, -7),
      owner_name: "Srikanth Recruiter",
      created_at: addDaysIso(today, -15)
    },
    {
      id: "cand_006",
      user_id: "u1",
      full_name: "Daniel Brooks",
      email: "daniel.brooks@example.com",
      phone: "+1 312-555-0141",
      location: "Chicago",
      status: "rejected",
      source: "Referral",
      current_title: "Backend Engineer",
      years_experience: 9,
      skills: "Node.js, PostgreSQL, Distributed Systems",
      last_contacted_at: addDaysIso(today, -11),
      owner_name: "Srikanth Recruiter",
      created_at: addDaysIso(today, -60)
    },
    {
      id: "cand_007",
      user_id: "u2",
      full_name: "Olivia Smith",
      email: "olivia.smith@example.com",
      phone: "+1 214-555-0161",
      location: "Dallas",
      status: "interviewing",
      source: "Agency",
      current_title: "Recruiting Coordinator",
      years_experience: 3,
      skills: "Scheduling, ATS, Candidate Experience",
      last_contacted_at: addDaysIso(today, -3),
      owner_name: "Maya Recruiter",
      created_at: addDaysIso(today, -18)
    }
  ]);

  insert(db, "jobs", [
    {
      id: "job_001",
      user_id: "u1",
      title: "Senior Frontend Engineer",
      department: "Engineering",
      location: "Miami",
      status: "open",
      hiring_manager: "Nina Patel",
      opened_at: addDaysIso(today, -45)
    },
    {
      id: "job_002",
      user_id: "u1",
      title: "Machine Learning Engineer",
      department: "AI",
      location: "Remote",
      status: "open",
      hiring_manager: "Arjun Mehta",
      opened_at: addDaysIso(today, -30)
    },
    {
      id: "job_003",
      user_id: "u1",
      title: "Customer Success Manager",
      department: "Customer Success",
      location: "Miami",
      status: "open",
      hiring_manager: "Kelly Rogers",
      opened_at: addDaysIso(today, -12)
    },
    {
      id: "job_004",
      user_id: "u1",
      title: "Product Manager",
      department: "Product",
      location: "Austin",
      status: "paused",
      hiring_manager: "Miguel Santos",
      opened_at: addDaysIso(today, -22)
    },
    {
      id: "job_005",
      user_id: "u2",
      title: "Recruiting Coordinator",
      department: "People",
      location: "Dallas",
      status: "open",
      hiring_manager: "Maya Recruiter",
      opened_at: addDaysIso(today, -9)
    }
  ]);

  insert(db, "applications", [
    {
      id: "app_001",
      user_id: "u1",
      candidate_id: "cand_001",
      job_id: "job_001",
      status: "active",
      stage: "final interview",
      applied_at: addDaysIso(today, -28),
      score: 91
    },
    {
      id: "app_002",
      user_id: "u1",
      candidate_id: "cand_002",
      job_id: "job_004",
      status: "active",
      stage: "phone screen",
      applied_at: addDaysIso(today, -17),
      score: 78
    },
    {
      id: "app_003",
      user_id: "u1",
      candidate_id: "cand_003",
      job_id: "job_002",
      status: "active",
      stage: "offer",
      applied_at: addDaysIso(today, -33),
      score: 94
    },
    {
      id: "app_004",
      user_id: "u1",
      candidate_id: "cand_004",
      job_id: "job_003",
      status: "active",
      stage: "new application",
      applied_at: addDaysIso(today, -5),
      score: 72
    },
    {
      id: "app_005",
      user_id: "u1",
      candidate_id: "cand_005",
      job_id: "job_002",
      status: "active",
      stage: "technical interview",
      applied_at: addDaysIso(today, -13),
      score: 86
    },
    {
      id: "app_006",
      user_id: "u1",
      candidate_id: "cand_006",
      job_id: "job_001",
      status: "closed",
      stage: "rejected",
      applied_at: addDaysIso(today, -52),
      score: 64
    },
    {
      id: "app_007",
      user_id: "u2",
      candidate_id: "cand_007",
      job_id: "job_005",
      status: "active",
      stage: "onsite",
      applied_at: addDaysIso(today, -8),
      score: 82
    }
  ]);

  insert(db, "interviews", [
    {
      id: "int_001",
      user_id: "u1",
      candidate_id: "cand_001",
      job_id: "job_001",
      interview_type: "Final panel",
      starts_on: today,
      starts_at: "10:00",
      duration_minutes: 60,
      interviewer: "Nina Patel",
      status: "scheduled"
    },
    {
      id: "int_002",
      user_id: "u1",
      candidate_id: "cand_005",
      job_id: "job_002",
      interview_type: "Technical screen",
      starts_on: today,
      starts_at: "14:30",
      duration_minutes: 45,
      interviewer: "Arjun Mehta",
      status: "scheduled"
    },
    {
      id: "int_003",
      user_id: "u1",
      candidate_id: "cand_003",
      job_id: "job_002",
      interview_type: "Offer discussion",
      starts_on: addDaysIso(today, 1),
      starts_at: "11:00",
      duration_minutes: 30,
      interviewer: "Arjun Mehta",
      status: "scheduled"
    },
    {
      id: "int_004",
      user_id: "u1",
      candidate_id: "cand_002",
      job_id: "job_004",
      interview_type: "Recruiter screen",
      starts_on: addDaysIso(today, -1),
      starts_at: "09:00",
      duration_minutes: 30,
      interviewer: "Srikanth Recruiter",
      status: "completed"
    },
    {
      id: "int_005",
      user_id: "u2",
      candidate_id: "cand_007",
      job_id: "job_005",
      interview_type: "Onsite loop",
      starts_on: today,
      starts_at: "13:00",
      duration_minutes: 90,
      interviewer: "Maya Recruiter",
      status: "scheduled"
    }
  ]);
}
