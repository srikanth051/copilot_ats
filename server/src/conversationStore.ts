import { randomUUID } from "node:crypto";
import { queryRows, runSql } from "./db.js";
import type { ConversationSessionRow, ConversationTurn, IntentName } from "./types.js";

interface MessageRow {
  id: string;
  session_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  intent: IntentName | null;
  tool_arguments: string | null;
  created_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function titleFromMessage(message: string): string {
  const words = message.trim().replace(/\s+/g, " ").split(" ").slice(0, 8).join(" ");
  return words.length > 56 ? `${words.slice(0, 53)}...` : words || "New ATS query";
}

function parseArguments(value: string | null): Record<string, unknown> | undefined {
  if (!value) return undefined;
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function toTurn(row: MessageRow): ConversationTurn {
  return {
    role: row.role,
    content: row.content,
    intent: row.intent ?? undefined,
    arguments: parseArguments(row.tool_arguments)
  };
}

export async function ensureConversationSession(
  userId: string,
  sessionId: string | undefined,
  firstMessage: string
): Promise<ConversationSessionRow> {
  if (sessionId) {
    const [existing] = await queryRows<ConversationSessionRow>(
      `
        SELECT id, user_id, title, created_at, updated_at
        FROM conversation_sessions
        WHERE id = $sessionId AND user_id = $userId
        LIMIT 1
      `,
      { $sessionId: sessionId, $userId: userId }
    );

    if (!existing) {
      throw new Error("Conversation session not found for this user.");
    }

    return existing;
  }

  const id = randomUUID();
  const createdAt = nowIso();
  const title = titleFromMessage(firstMessage);
  await runSql(
    `
      INSERT INTO conversation_sessions (id, user_id, title, created_at, updated_at)
      VALUES ($id, $userId, $title, $createdAt, $updatedAt)
    `,
    {
      $id: id,
      $userId: userId,
      $title: title,
      $createdAt: createdAt,
      $updatedAt: createdAt
    }
  );

  return { id, user_id: userId, title, created_at: createdAt, updated_at: createdAt };
}

export async function appendConversationMessage(
  sessionId: string,
  userId: string,
  turn: ConversationTurn
): Promise<void> {
  const createdAt = nowIso();
  await runSql(
    `
      INSERT INTO conversation_messages
        (id, session_id, user_id, role, content, intent, tool_arguments, created_at)
      VALUES
        ($id, $sessionId, $userId, $role, $content, $intent, $toolArguments, $createdAt)
    `,
    {
      $id: randomUUID(),
      $sessionId: sessionId,
      $userId: userId,
      $role: turn.role,
      $content: turn.content,
      $intent: turn.intent ?? null,
      $toolArguments: turn.arguments ? JSON.stringify(turn.arguments) : null,
      $createdAt: createdAt
    }
  );
  await runSql(
    "UPDATE conversation_sessions SET updated_at = $updatedAt WHERE id = $sessionId AND user_id = $userId",
    { $updatedAt: createdAt, $sessionId: sessionId, $userId: userId }
  );
}

export async function getConversationHistory(
  sessionId: string,
  userId: string,
  limit = 12
): Promise<ConversationTurn[]> {
  const rows = await queryRows<MessageRow>(
    `
      SELECT id, session_id, user_id, role, content, intent, tool_arguments, created_at
      FROM conversation_messages
      WHERE session_id = $sessionId AND user_id = $userId
      ORDER BY created_at DESC
      LIMIT $limit
    `,
    { $sessionId: sessionId, $userId: userId, $limit: limit }
  );

  return rows.reverse().map(toTurn);
}

export async function listConversationSessions(userId: string): Promise<ConversationSessionRow[]> {
  return queryRows<ConversationSessionRow>(
    `
      SELECT id, user_id, title, created_at, updated_at
      FROM conversation_sessions
      WHERE user_id = $userId
      ORDER BY updated_at DESC
      LIMIT 30
    `,
    { $userId: userId }
  );
}

export async function listConversationMessages(
  sessionId: string,
  userId: string
): Promise<ConversationTurn[]> {
  const rows = await queryRows<MessageRow>(
    `
      SELECT id, session_id, user_id, role, content, intent, tool_arguments, created_at
      FROM conversation_messages
      WHERE session_id = $sessionId AND user_id = $userId
      ORDER BY created_at ASC
    `,
    { $sessionId: sessionId, $userId: userId }
  );
  return rows.map(toTurn);
}
