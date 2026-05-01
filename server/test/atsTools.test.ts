import assert from "node:assert/strict";
import test from "node:test";
import { executeAtsTool } from "../src/ats/functions.js";
import { runAgent } from "../src/ai/agent.js";
import { login } from "../src/auth.js";
import {
  appendConversationMessage,
  ensureConversationSession,
  getConversationHistory
} from "../src/conversationStore.js";
import { queryRows } from "../src/db.js";
import { getUsageSummary, trackUsage } from "../src/usageStore.js";

test("agent requires OPENAI_API_KEY to be configured", async () => {
  const originalKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;

  await assert.rejects(
    () => runAgent("Who is interviewing today?", [], "u1"),
    /OPENAI_API_KEY/
  );

  if (originalKey) {
    process.env.OPENAI_API_KEY = originalKey;
  }
});

test("returns user-scoped interviews", async () => {
  const result = (await executeAtsTool(
    "getScheduledInterviews",
    { date: "today", status: "scheduled" },
    "u1"
  )) as { interviews: Array<{ candidate_name: string }> };

  assert.equal(result.interviews.length, 2);
  assert.deepEqual(
    result.interviews.map((interview) => interview.candidate_name),
    ["John Doe", "Aisha Khan"]
  );
});

test("keeps other users' candidates out of scoped results", async () => {
  const result = (await executeAtsTool(
    "getCandidateProfile",
    { name: "Olivia Smith" },
    "u1"
  )) as { candidates: unknown[] };

  assert.equal(result.candidates.length, 0);
});

test("rejects non-read-only SQL statements", async () => {
  await assert.rejects(
    () => queryRows("DELETE FROM candidates WHERE id = $id", { $id: "cand_001" }),
    /Only read-only SELECT/
  );
});

test("authenticates demo users and rejects wrong passwords", async () => {
  const valid = await login("srikanth@example.com", "password123");
  assert.equal(valid?.user.id, "u1");
  assert.equal(valid?.user.role, "recruiter");

  const invalid = await login("srikanth@example.com", "wrong");
  assert.equal(invalid, undefined);
});

test("persists conversation history per user session", async () => {
  const session = await ensureConversationSession("u1", undefined, "Show me open roles");
  await appendConversationMessage(session.id, "u1", {
    role: "user",
    content: "Show me open roles"
  });
  await appendConversationMessage(session.id, "u1", {
    role: "assistant",
    content: "2 open roles",
    intent: "getOpenPositions",
    arguments: { location: "Miami" }
  });

  const history = await getConversationHistory(session.id, "u1");
  assert.equal(history.length, 2);
  assert.equal(history[1].intent, "getOpenPositions");

  await assert.rejects(
    () => ensureConversationSession("u2", session.id, "Try another user's session"),
    /not found/
  );
});

test("tracks usage summary", async () => {
  await trackUsage({
    userId: "u1",
    eventName: "chat.query",
    intent: "getOpenPositions",
    source: "agent",
    success: true,
    elapsedMs: 42,
    promptChars: 20,
    responseChars: 80
  });

  const summary = await getUsageSummary("u1", "recruiter");
  assert.ok(summary.totals.totalQueries >= 1);
  assert.ok(summary.byIntent.some((row) => row.intent === "getOpenPositions"));
});
