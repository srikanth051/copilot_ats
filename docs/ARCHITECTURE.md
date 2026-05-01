# Architecture

## Goal

Build a practical, read-only ATS Copilot that converts recruiter questions into scoped ATS function calls, then returns structured and readable answers.

## System Flow

```text
React Chat UI
  -> Login -> bearer token
  -> POST /api/chat
  -> LangChain ATS Agent (multi-step loop, max 5 steps)
       -> ChatOpenAI with bound ATS tools (zod-validated schemas)
       -> picks 0..N tools per turn, executes them, sees results, decides next move
       -> finalizes a grounded markdown answer
  -> ATS Function Layer (read-only SQL SELECT queries, user-scoped)
  -> persisted conversation + usage event (intent, steps, tool calls, tokens)
  -> JSON response plus markdown answer
```

## Key Design Decisions

### 1. LLM Does Not Query SQL Directly

The LLM can only select from allowed tool schemas:

- `getScheduledInterviews`
- `getCandidateProfile`
- `getOpenPositions`
- `getApplicationsByJob`
- `getHiringStats`
- `getCandidatesByStatus`
- `getUncontactedCandidates`

This avoids SQL injection, hallucinated table names, and accidental write operations.

### 2. Read-Only Boundary Is Enforced In Multiple Places

- No create/update/delete routes exist.
- The router rejects mutation-like requests.
- The SQL helper only accepts `SELECT` or `WITH` statements.
- All tool implementations use parameterized queries.
- User scope is applied inside every query with `user_id`.
- Auth/session/usage writes are system metadata only; ATS data remains read-only.

### 3. SQL.js Was Chosen For Evaluation Simplicity

SQL.js provides SQLite behavior without requiring a native database server or local SQLite install. It is enough for a technical assignment and keeps setup small.

For production, I would replace it with Postgres using the same function boundary.

### 4. Multi-Step LangChain Agent

The backend uses one LangChain `ChatOpenAI` model with the seven ATS functions bound as tools (zod-validated schemas). The agent runs a small ReAct-style loop:

1. Send the system prompt + last 6 conversation turns + the user's question.
2. The model emits zero or more `tool_calls`.
3. Each tool call is executed with the authenticated `user_id` injected; results are appended as `ToolMessage`s.
4. Loop until the model returns a tool-free reply, or the step budget (5) is exhausted.

This means the agent can answer compound questions ("Pull John Doe's profile and check his interviews") by composing multiple tools — the previous one-shot router could not.

There is no offline fallback. If `OPENAI_API_KEY` is missing or the OpenAI call fails, the API returns an agent-unavailable error.

Files:
- `server/src/ai/prompts.ts` — system prompt, isolated from runtime code.
- `server/src/ai/agentFactory.ts` — model construction + budgets (`MAX_AGENT_STEPS`, `MAX_HISTORY_TURNS`).
- `server/src/ai/atsTools.ts` — ATS functions wrapped as LangChain tools, with `userId` captured per request.
- `server/src/ai/agent.ts` — the loop itself.

### 5. Conversation Memory Is Persisted

The backend stores conversation sessions and messages in SQL. This supports follow-ups such as:

- "What about tomorrow?"
- "What about Miami?"

Sessions are scoped by authenticated user, so one user cannot load another user's conversation history.

### 6. Basic Access Control

Users sign in with email and password. The server creates bearer-token sessions in `auth_sessions`.

Every protected endpoint resolves the current user from the bearer token. ATS queries use that user ID as a mandatory SQL filter.

### 7. Usage Tracking And Logging

Each chat request records:

- user ID
- session ID
- event name
- intent
- routing source
- success/failure
- latency
- prompt and response character counts
- OpenAI prompt/completion/total tokens when the LLM path is used
- model names used by routing and grounded answer formatting

Logs are emitted as structured JSON for easier ingestion by a log pipeline.
Sensitive log metadata keys such as authorization, token, password, secret, API key, and cookie are redacted.

## Data Model

Tables:

- `users`
- `auth_sessions`
- `conversation_sessions`
- `conversation_messages`
- `usage_events`
- `candidates`
- `jobs`
- `applications`
- `interviews`

The seed data includes multiple users so access control can be demonstrated. For example, user `u1` cannot see user `u2` candidate data.

## Edge Cases Handled

- Unknown or unsupported query: returns a graceful explanation and suggestions.
- Mutation request: rejected as read-only.
- No matching records: returns a clean empty-state response.
- Ambiguous candidate profile: returns matching candidates and asks for a more specific query.
- Missing OpenAI key: returns an agent-unavailable error instead of fake intelligence.
- User scope: all ATS data functions filter by `user_id`.
- Unauthorized access: protected endpoints require a bearer token.
- Session isolation: users can only load their own conversations.

## Trade-Offs

- SQL.js is simple and portable, but not a production database.
- SQL.js is still in-memory, so data resets when the server restarts.
- Password hashing is intentionally simple for the assignment. Production should use bcrypt/argon2 and proper secret management.
- The LLM formats grounded ATS JSON, but production should add evals to check answer faithfulness.

## Improvements With More Time

- Add Postgres and migrations.
- Add full role-based authorization policies.
- Add OpenTelemetry traces and dashboard analytics.
- Add evaluations for natural-language routing accuracy.
- Add streaming responses.
- Add richer table rendering in the frontend.
- Add date range parsing for "this week", "next week", and "last month".
- Add Docker Compose for one-command setup.
