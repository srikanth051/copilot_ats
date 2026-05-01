CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('recruiter', 'admin')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE conversation_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE conversation_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  intent TEXT,
  tool_arguments TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES conversation_sessions(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE usage_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  session_id TEXT,
  event_name TEXT NOT NULL,
  intent TEXT,
  source TEXT,
  success INTEGER NOT NULL CHECK (success IN (0, 1)),
  elapsed_ms INTEGER,
  prompt_chars INTEGER,
  response_chars INTEGER,
  metadata TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (session_id) REFERENCES conversation_sessions(id)
);

CREATE TABLE candidates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  location TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('new', 'screening', 'interviewing', 'offer', 'hired', 'rejected', 'inactive')),
  source TEXT NOT NULL,
  current_title TEXT NOT NULL,
  years_experience INTEGER NOT NULL CHECK (years_experience >= 0),
  skills TEXT NOT NULL,
  last_contacted_at TEXT,
  owner_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  department TEXT NOT NULL,
  location TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'closed', 'paused')),
  hiring_manager TEXT NOT NULL,
  opened_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'closed')),
  stage TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id),
  FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE TABLE interviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  candidate_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  interview_type TEXT NOT NULL,
  starts_on TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  interviewer TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (candidate_id) REFERENCES candidates(id),
  FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE INDEX idx_candidates_user_status ON candidates(user_id, status);
CREATE INDEX idx_candidates_user_contact ON candidates(user_id, last_contacted_at);
CREATE INDEX idx_jobs_user_status_location ON jobs(user_id, status, location);
CREATE INDEX idx_applications_user_job ON applications(user_id, job_id);
CREATE INDEX idx_interviews_user_date ON interviews(user_id, starts_on);
CREATE INDEX idx_auth_sessions_user ON auth_sessions(user_id, expires_at);
CREATE INDEX idx_conversation_sessions_user ON conversation_sessions(user_id, updated_at);
CREATE INDEX idx_conversation_messages_session ON conversation_messages(session_id, created_at);
CREATE INDEX idx_usage_events_user_time ON usage_events(user_id, created_at);
