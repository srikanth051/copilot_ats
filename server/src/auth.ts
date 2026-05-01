import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { queryRows, runSql } from "./db.js";
import { verifyPassword } from "./security/passwords.js";
import type { AuthenticatedUser, UserRow } from "./types.js";

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  token: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function expiryIso(days = 1): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function publicUser(user: UserRow): AuthenticatedUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role
  };
}

function bearerToken(req: Request): string | undefined {
  const header = req.header("authorization");
  if (!header?.toLowerCase().startsWith("bearer ")) {
    return undefined;
  }
  return header.slice("bearer ".length).trim();
}

export async function login(email: string, password: string): Promise<{
  token: string;
  expiresAt: string;
  user: AuthenticatedUser;
} | undefined> {
  const [user] = await queryRows<UserRow>(
    `
      SELECT id, email, password_hash, name, role, active
      FROM users
      WHERE lower(email) = lower($email)
      LIMIT 1
    `,
    { $email: email.trim() }
  );

  if (!user || user.active !== 1 || !verifyPassword(password, user.password_hash)) {
    return undefined;
  }

  const token = randomUUID();
  const createdAt = nowIso();
  const expiresAt = expiryIso();
  await runSql(
    `
      INSERT INTO auth_sessions (id, user_id, created_at, expires_at, last_seen_at)
      VALUES ($id, $userId, $createdAt, $expiresAt, $lastSeenAt)
    `,
    {
      $id: token,
      $userId: user.id,
      $createdAt: createdAt,
      $expiresAt: expiresAt,
      $lastSeenAt: createdAt
    }
  );

  return { token, expiresAt, user: publicUser(user) };
}

export async function logout(token: string): Promise<void> {
  await runSql("DELETE FROM auth_sessions WHERE id = $token", { $token: token });
}

export async function getUserForToken(token: string): Promise<AuthenticatedUser | undefined> {
  const [user] = await queryRows<UserRow>(
    `
      SELECT u.id, u.email, u.password_hash, u.name, u.role, u.active
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = $token
        AND s.expires_at > $now
        AND u.active = 1
      LIMIT 1
    `,
    { $token: token, $now: nowIso() }
  );

  if (!user) {
    return undefined;
  }

  await runSql(
    "UPDATE auth_sessions SET last_seen_at = $lastSeenAt WHERE id = $token",
    { $lastSeenAt: nowIso(), $token: token }
  );

  return publicUser(user);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = bearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Unauthorized", message: "Missing bearer token." });
    return;
  }

  getUserForToken(token)
    .then((user) => {
      if (!user) {
        res.status(401).json({ error: "Unauthorized", message: "Invalid or expired session." });
        return;
      }
      (req as AuthenticatedRequest).user = user;
      (req as AuthenticatedRequest).token = token;
      next();
    })
    .catch(next);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = (req as AuthenticatedRequest).user;
  if (user.role !== "admin") {
    res.status(403).json({ error: "Forbidden", message: "Admin access required." });
    return;
  }
  next();
}
