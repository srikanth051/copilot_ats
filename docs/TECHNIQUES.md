# Techniques Used

## Solution Architecture Techniques

### Boundary First Design

The first design boundary is between natural language and data access. The LLM is not trusted with database access. It can only pick from predefined read-only functions.

This is the safest pattern for an enterprise copilot because it separates:

- intent interpretation
- authorization
- data retrieval
- response formatting

### Tool Calling Pattern

The AI layer exposes function schemas with descriptions and parameter shapes through LangChain's `bindTools`. The routing agent's job is only to select the correct function and arguments.

This makes the system easier to test because the important output is structured:

```json
{
  "name": "getOpenPositions",
  "arguments": {
    "location": "Miami"
  }
}
```

### Defense In Depth For Read-Only Safety

Read-only behavior is protected by multiple controls:

- No write tools exist.
- Mutating user intents route to `unknown`.
- REST routes are read-only except chat.
- SQL helper rejects non-SELECT statements.
- Query parameters are bound, not interpolated.

### Grounded Response Generation

Responses are generated from function outputs, not from free-form LLM guesses. This keeps answers traceable to ATS data.

### Agent-Only AI Routing

LangChain `ChatOpenAI` tool calling is the only routing path. If the agent is not configured, the API returns an error instead of using local keyword rules.

### Prompt Separation

Routing and answer-generation prompts live in `server/src/ai/prompts.ts`. Keeping prompts out of request handlers makes the agent behavior easier to review, tune, and evaluate without mixing it into Express code.

### Persisted Conversation Memory

Conversation sessions and messages are stored in SQL and scoped to the authenticated user. The router receives recent turns, so follow-up questions can depend on prior context.

### User Scope As A First-Class Filter

Every function receives `userId` and every SQL query filters by that user. This prevents cross-user leakage and demonstrates access-control thinking.

### Usage Analytics As A Product Signal

Each chat request records intent, source, latency, success, rough prompt/response size, and real OpenAI token usage when the LLM path is used. This makes it possible to evaluate adoption, slow paths, failed intents, and high-value recruiter workflows.

### Redacted Structured Logging

Logs are JSON-shaped and redact sensitive metadata keys before output. This mirrors the sibling service pattern of preventing tokens, cookies, passwords, and API keys from leaking into logs.

### Thin UI, Strong Backend Contract

The frontend is intentionally simple. It sends messages and renders answers. Business logic stays server-side where it can be tested and secured.

## Critical Engineering Choices

### Why Not Let The LLM Write SQL?

LLM-generated SQL would increase risk:

- hallucinated tables or columns
- accidental data mutation
- injection-like behavior
- inconsistent authorization
- harder testing

Using fixed backend functions is safer and easier to evaluate.

### Why SQL.js?

It gives SQL semantics with a low setup cost. It is appropriate for a 6-10 hour assignment. The code is structured so it can be replaced with Postgres later.

### Why Ground The Answer Formatter?

For ATS data, correctness matters more than creative language. The answer formatter receives only the function output JSON and is instructed not to invent records, dates, counts, or recommendations.

## Evaluation Readiness Checklist

- React chat interface exists.
- Login page exists.
- Loading state exists.
- Follow-up questions are supported with persisted session history.
- SQL-backed ATS data exists.
- LLM tool-calling integration exists.
- No local/offline fallback exists.
- At least four required functions are implemented. This app implements seven.
- No data mutation tools or routes exist.
- Unknown queries are handled gracefully.
- Usage tracking and structured logging exist.
- Setup and walkthrough notes are included.
