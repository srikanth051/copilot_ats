import { randomUUID } from "node:crypto";
import { queryRows, runSql } from "./db.js";
import type { IntentName, RoutingSource } from "./types.js";

export interface UsageEventInput {
  userId?: string;
  sessionId?: string;
  eventName: string;
  intent?: IntentName;
  source?: RoutingSource;
  success: boolean;
  elapsedMs?: number;
  promptChars?: number;
  responseChars?: number;
  metadata?: Record<string, unknown>;
}

export async function trackUsage(event: UsageEventInput): Promise<void> {
  await runSql(
    `
      INSERT INTO usage_events
        (id, user_id, session_id, event_name, intent, source, success, elapsed_ms,
         prompt_chars, response_chars, metadata, created_at)
      VALUES
        ($id, $userId, $sessionId, $eventName, $intent, $source, $success, $elapsedMs,
         $promptChars, $responseChars, $metadata, $createdAt)
    `,
    {
      $id: randomUUID(),
      $userId: event.userId ?? null,
      $sessionId: event.sessionId ?? null,
      $eventName: event.eventName,
      $intent: event.intent ?? null,
      $source: event.source ?? null,
      $success: event.success ? 1 : 0,
      $elapsedMs: event.elapsedMs ?? null,
      $promptChars: event.promptChars ?? null,
      $responseChars: event.responseChars ?? null,
      $metadata: event.metadata ? JSON.stringify(event.metadata) : null,
      $createdAt: new Date().toISOString()
    }
  );
}

export async function getUsageSummary(userId: string, role: string): Promise<{
  totals: {
    totalQueries: number;
    successfulQueries: number;
    averageLatencyMs: number;
    totalPromptChars: number;
    totalResponseChars: number;
  };
  byIntent: Array<{ intent: string; count: number }>;
  recent: Array<{
    event_name: string;
    intent: string | null;
    source: string | null;
    success: number;
    elapsed_ms: number | null;
    created_at: string;
  }>;
}> {
  const scope = role === "admin" ? "" : "WHERE user_id = $userId";
  const params = { $userId: userId };

  const [totals] = await queryRows<{
    totalQueries: number;
    successfulQueries: number;
    averageLatencyMs: number | null;
    totalPromptChars: number | null;
    totalResponseChars: number | null;
  }>(
    `
      SELECT
        count(*) AS totalQueries,
        sum(CASE WHEN success = 1 THEN 1 ELSE 0 END) AS successfulQueries,
        avg(elapsed_ms) AS averageLatencyMs,
        sum(prompt_chars) AS totalPromptChars,
        sum(response_chars) AS totalResponseChars
      FROM usage_events
      ${scope}
    `,
    params
  );

  const byIntent = await queryRows<{ intent: string; count: number }>(
    `
      SELECT coalesce(intent, 'unknown') AS intent, count(*) AS count
      FROM usage_events
      ${scope}
      GROUP BY coalesce(intent, 'unknown')
      ORDER BY count DESC, intent ASC
    `,
    params
  );

  const recent = await queryRows<{
    event_name: string;
    intent: string | null;
    source: string | null;
    success: number;
    elapsed_ms: number | null;
    created_at: string;
  }>(
    `
      SELECT event_name, intent, source, success, elapsed_ms, created_at
      FROM usage_events
      ${scope}
      ORDER BY created_at DESC
      LIMIT 20
    `,
    params
  );

  return {
    totals: {
      totalQueries: totals?.totalQueries ?? 0,
      successfulQueries: totals?.successfulQueries ?? 0,
      averageLatencyMs: Math.round(totals?.averageLatencyMs ?? 0),
      totalPromptChars: totals?.totalPromptChars ?? 0,
      totalResponseChars: totals?.totalResponseChars ?? 0
    },
    byIntent,
    recent
  };
}
